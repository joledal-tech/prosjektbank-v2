#!/usr/bin/env python3
"""
Idempotent bulk importer and enricher for all ØMF reference projects and client
certificates in '/Users/JoranLedal/Downloads/02 Referanser og attester'.

- Deduplicates and merges folders ('Volla Skole' + 'ROT-prosjekter/Volla Skole')
  and splits multi-project folders ('Favn' -> Klyngetun + Chalet Rekketun) -> 67 unique projects.
- Matches and enriches the 14 existing database projects without creating duplicates
  or overwriting manually curated gallery images.
- Extracts text deterministically from Word (.doc/.docx via macOS textutil), PDF
  (word-coordinate column-split via pdfplumber), client Attester, and
  'Referanseliste prosjekter.xlsx', supplemented by verified visual transcriptions
  for flattened/scanned PDFs.
- Assigns canonical A-H 'structured_tags' + ad-hoc 'tags'.
- Extracts clean RGB project photos (filtering ØMF logos, header bars, and attest
  scans; cropping composite photo sheets for GLØR and Pellestova; sorting hero
  image first) and links all original Word/PDF/Attest/BREEAM files as ProjectAttachment.
"""

from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import os
import re
import shutil
import subprocess
import unicodedata
import uuid
import xml.etree.ElementTree as ET
import zipfile
from dataclasses import dataclass, field
from io import BytesIO
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pdfplumber
from PIL import Image
from pypdf import PdfReader

import models
from database import get_session_local

BASE_DIR = Path(__file__).resolve().parent
SOURCE_ROOT = Path("/Users/JoranLedal/Downloads/02 Referanser og attester")

IMG_OUT_DIR = BASE_DIR / "static" / "uploaded_images"
ATT_OUT_DIR = BASE_DIR / "static" / "project_attachments"


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text or "")


def norm_key(text: str) -> str:
    s = nfc(text).lower().strip()
    s = re.sub(r"\s+", " ", s)
    return s


# Explicit mapping from canonical source key -> existing PostgreSQL project ID (14 projects)
EXISTING_DB_MAP: Dict[str, int] = {
    "bråsetveien 10": 19,
    "bnh birger n haug": 21,
    "arenarena": 22,
    "favn::klyngetun": 31,
    "favn::rekketun": 32,
    "bryggeribakken og bryggerigården": 39,
    "krødsherad brannstasjon": 41,
    "kolsås kaserne": 45,
    "tofte brannstasjon": 46,
    "eidskog beredskapssenter": 47,
    "skogmo park barnehage": 48,
    "eda og eidskog politistasjon": 49,
    "osl unsø": 52,
    "ridabu barnehage": 53,
}

ATTEST_ONLY_KEYS = {
    "gystadmarka avfallssuganlegg",
    "hvam nordre",
    "kurland ungdomsklubb",
    "orbit arena",
    "stena recycling",
}

# Verified full records for flattened/scanned PDFs and client-attest-only folders
CURATED_RECORDS: Dict[str, Dict[str, Any]] = {
    "gystadmarka avfallssuganlegg": {
        "name": "GYSTADMARKA AVFALLSSUGANLEGG",
        "location": "JESSHEIM",
        "type": "Industri og miljøbygg",
        "time_frame": "Januar 2022 – november 2022",
        "contract_type": "Totalentreprise",
        "performed_by": "ØMF Romerike Kongsvinger AS",
        "area_m2": 400,
        "area_unit": "BRA",
        "contract_value_mnok": 26.3,
        "certification": "",
        "client": "Ullensaker kommune",
        "contact_person": "Irina Håkonsen",
        "contact_phone": "404 41 866",
        "contact_email": "irina.hakonsen@ullensaker.kommune.no",
        "description": (
            "Oppføring av ny terminalbygning for Gystadmarka avfallssuganlegg for Ullensaker kommune "
            "bestående av totalt ca. 400 m² bygg og tilhørende utomhusområde på ca. 2.500 m².\n\n"
            "Prosjektet ble gjennomført i totalentreprise i perioden januar 2022 til november 2022, "
            "og overlevert til avtalt tid og med avtalt kvalitet."
        ),
        "role_description": "Totalentreprenør med ansvar for prosjektering og utførelse.",
    },
    "hvam nordre": {
        "name": "HVAM NORDRE – OLAVSGÅRD",
        "location": "LILLESTRØM",
        "type": "Forretningsbygg",
        "time_frame": "August 2018 – mars 2020",
        "contract_type": "Totalentreprise",
        "performed_by": "Ø.M. Fjeld AS",
        "area_m2": 13750,
        "area_unit": "BTA",
        "contract_value_mnok": 160.0,
        "certification": "",
        "client": "Hvam Nordre AS c/o Rimfeldt Eiendom AS",
        "contact_person": "Bjørn Marius Ulimoen (OPAK AS)",
        "contact_phone": "905 11 490",
        "contact_email": "bjorn.ulimoen@opak.no",
        "description": (
            "Oppføring av to frittstående nybygg på totalt ca. 13.750 m² BTA (fordelt på ca. 10.000 m² BTA "
            "og 3.750 m² BTA) med tilhørende utomhusarealer på Hvam Nordre ved Olavsgård i Lillestrøm.\n\n"
            "Bygg 1 inneholder parkeringskjeller samt to plan med salgsarealer for biler, kontorer, vaskehall "
            "og klargjøringshall. Bygg 2 består av lakkeringsverksted, verksted for NAF og verksted for "
            "Hurtigruta Carglass med kontorarealer i plan 2.\n\n"
            "Byggene ligger i byggegrensen til et 420 kVA luftstrekk fra Statnett med tilhørende krevende "
            "sikkerhets- og utførelsesregime, samt håndtering av forurensede masser i grunnen."
        ),
        "role_description": "Totalentreprenør.",
    },
    "kurland ungdomsklubb": {
        "name": "KURLAND UNGDOMSKLUBB",
        "location": "LØRENSKOG",
        "type": "Offentlig",
        "time_frame": "Juni 2022 – mai 2024",
        "contract_type": "Totalentreprise",
        "performed_by": "ØMF Romerike Kongsvinger AS",
        "area_m2": 280,
        "area_unit": "BRA",
        "contract_value_mnok": 8.8,
        "certification": "",
        "client": "Lørenskog kommune",
        "contact_person": "Jostein Nicolaysen",
        "contact_phone": "951 10 616",
        "contact_email": "jnc@lorenskog.kommune.no",
        "description": (
            "Ombygging og rehabilitering av lokaler til ny ungdomsklubb på Kurland for Lørenskog kommune "
            "(ca. 280 m² BRA).\n\n"
            "Prosjektet ble gjennomført i totalentreprise med innvendig ombygging, tekniske oppgraderinger "
            "og tilpasning til ungdoms- og kulturaktiviteter."
        ),
        "role_description": "Totalentreprenør.",
    },
    "orbit arena": {
        "name": "ORBIT ARENA",
        "location": "JESSHEIM",
        "type": "Næring",
        "time_frame": "Juni 2019 – september 2020",
        "contract_type": "Totalentreprise",
        "performed_by": "ØMF Romerike Kongsvinger AS",
        "area_m2": 2179,
        "area_unit": "BTA",
        "contract_value_mnok": 103.6,
        "certification": "",
        "client": "OrbitArena AS",
        "contact_person": "Hanne Ulsletten",
        "contact_phone": "905 92 664",
        "contact_email": "hu@orbitarena.no",
        "description": (
            "Nybygg av kombinasjonsbygg med kontorer, produksjonslokaler, lager og utomhusarbeider i "
            "Industrivegen 18 på Jessheim for vekst- og arbeidsinkluderingsbedriften OrbitArena AS.\n\n"
            "Kontraktsarbeidene omfattet riving av eksisterende bygningsmasse, håndtering av forurensede "
            "masser i grunnen og oppføring av nytt bygg på 2.179 m² BTA i totalentreprise."
        ),
        "role_description": "Totalentreprenør (NS 8407).",
    },
    "stena recycling": {
        "name": "STENA RECYCLING – HØYENERGIBATTERIER",
        "location": "LILLESTRØM (FROGNER)",
        "type": "Industri og miljøbygg",
        "time_frame": "November 2023 – august 2024",
        "contract_type": "Totalentreprise",
        "performed_by": "ØMF Romerike Kongsvinger AS",
        "area_m2": 1200,
        "area_unit": "BRA",
        "contract_value_mnok": 45.0,
        "certification": "",
        "client": "Stena Recycling AS",
        "contact_person": "Snorre Kolseth",
        "contact_phone": "901 66 132",
        "contact_email": "snorre.kolseth@stenarecycling.com",
        "description": (
            "Oppføring av nytt anlegg for behandling av høyenergibatterier på Frogner for Stena Recycling AS "
            "i totalentreprise.\n\n"
            "Prosjektet omfatter produksjonsbygg med mesanin på totalt 800 m², administrasjonsbygg på "
            "340 m² i to etasjer (totalt 1.200 m² BRA) samt ca. 6.000 m² utomhusarealer med betongdekker "
            "og asfalt. Prosjektet ble overlevert til avtalt tid og kvalitet."
        ),
        "role_description": "Totalentreprenør.",
    },
    "glør": {
        "name": "GLØR – SERVICEBYGG",
        "location": "LILLEHAMMER",
        "type": "Industri og miljøbygg",
        "time_frame": "2019 – 2021",
        "contract_type": "Totalentreprise med samspill",
        "performed_by": "ØMF Evensen & Evensen AS",
        "area_m2": 1800,
        "area_unit": "BRA",
        "contract_value_mnok": 51.0,
        "certification": "Passivhus (50 % fornybar energi)",
        "client": "Renovasjonsselskapet GLØR IKS",
        "contact_person": "Tor Erik Aasen",
        "contact_phone": "951 92 666",
        "contact_email": "tor.erik.aasen@glor.no",
        "description": (
            "Servicebygg for alle aktiviteter ved avfallsplassen GLØR på Lillehammer.\n\n"
            "Bygget inneholder kantine, møterom, kontorer, vektoperatør-rom og sanitæravdeling med "
            "rene og urene soner, samt kjeller med tekniske rom, lager og treningsrom.\n\n"
            "Miljøprofil med passivhusstandard og 50 prosent fornybar energi. Prosjektet ble gjennomført "
            "etter målpris og samspillskriterier med full måloppnåelse på alle punkter."
        ),
        "role_description": "Totalentreprenør i samspill.",
    },
    "pellestova": {
        "name": "PELLESTOVA – OPPGRADERING OG NYBYGG",
        "location": "HAFJELL",
        "type": "Hotell",
        "time_frame": "2023 – d.d.",
        "contract_type": "Totalentreprise",
        "performed_by": "ØMF Evensen & Evensen AS",
        "area_m2": 9350,
        "area_unit": "BRA",
        "contract_value_mnok": 270.0,
        "certification": "",
        "client": "Gjelsten Holding",
        "contact_person": "Kjetil Tofthagen",
        "contact_phone": "414 44 615",
        "contact_email": "",
        "description": (
            "Arbeidene ved Pellestova på Hafjell omfatter både oppgradering av eksisterende hotelldel "
            "(ca. 2.050 m²), en helt ny etasje bestående av 16 hotellrom og et nybygg med restaurant og "
            "eget slakteri. I tillegg oppføres to nye leilighetsbygg med til sammen 16 leiligheter "
            "(nybygg totalt ca. 7.300 m²).\n\n"
            "Byggingen har foregått parallelt med etablering av brønnpark med 34 energibrønner, nye "
            "overvannsledninger og fjernvarmegrøfter mellom hotellbygg og nytt varmeanlegg."
        ),
        "role_description": "Totalentreprenør.",
    },
    "favn::klyngetun": {
        "name": "FAVN KLYNGETUN (BT 1 OG 2)",
        "location": "HAFJELL",
        "type": "Fritidsleiligheter",
        "time_frame": "2020 – 2022",
        "contract_type": "Totalentreprise",
        "performed_by": "ØMF Evensen & Evensen AS",
        "area_m2": 5570,
        "area_unit": "BRA",
        "contract_value_mnok": 204.0,
        "certification": "",
        "client": "AB Invest AS",
        "contact_person": "Gunnar Oveland",
        "contact_phone": "934 66 820",
        "contact_email": "gunnar@abinvest.no",
        "description": (
            "Bygging av frittstående leilighetsbygg i klyngetunform på Hafjell, med delvis felles kjeller "
            "under byggene.\n\n"
            "Byggetrinn 1 og 2 består av til sammen 10 leilighetsbygg i fire etasjer med parkeringskjeller, "
            "felles sentral for varmeanlegg, trimrom og konferanserom i kjeller.\n\n"
            "Sedum på tak og råbygg i betong/stål med ytterveggselementer av treverk. Vannbåren varme i alle "
            "rom unntatt bad (varmekabler)."
        ),
        "role_description": "",
    },
    "favn::rekketun": {
        "name": "FAVN CHALET REKKETUN (BT 1 OG 2)",
        "location": "HAFJELL",
        "type": "Fritidsleiligheter",
        "time_frame": "2021 – 2023",
        "contract_type": "Totalentreprise",
        "performed_by": "ØMF Evensen & Evensen AS",
        "area_m2": 5256,
        "area_unit": "BRA",
        "contract_value_mnok": 197.0,
        "certification": "",
        "client": "Alpinco Gondoltoppen AS (AB Invest AS)",
        "contact_person": "Gunnar Oveland",
        "contact_phone": "934 66 820",
        "contact_email": "gunnar@abinvest.no",
        "description": (
            "48 selveierleiligheter fordelt på 12 bygningskropper med felles parkeringskjeller pr. byggetrinn, "
            "beliggende i skrånet terreng parallelt med alpinbakken på Hafjell.\n\n"
            "Høy prisklasse og bevisst kjøpegruppe med gjennomgående høyt fokus på utførelseskvalitet, "
            "spesielt på panel- og flisarbeider.\n\n"
            "Plate på mark med Vartdal ringmurssystem, montasje av prefabrikkerte veggelementer av tre, "
            "hulldekker og lett-tak-elementer med høy grad av egenproduksjon."
        ),
        "role_description": "",
    },
    "coca cola": {
        "name": "COCA-COLA ROBSRUDSKOGEN – OMBYGGING PRODUKSJON",
        "location": "LØRENSKOG",
        "type": "Industri og miljøbygg",
        "time_frame": "Mai 2022 – januar 2023",
        "contract_type": "Totalentreprise / NS 8405",
        "performed_by": "ØMF Romerike Kongsvinger AS",
        "area_m2": 1200,
        "area_unit": "BRA",
        "contract_value_mnok": 15.0,
        "certification": "",
        "client": "Coca-Cola Europacific Partners Norge AS",
        "contact_person": "Hilde Brændshøi",
        "contact_phone": "480 77 834",
        "contact_email": "hbraendshoi@ccep.com",
        "description": (
            "Ombygging og rehabilitering av innvendige produksjonslokaler ved Coca-Cola på Robsrudskogen "
            "for etablering av nye produksjonslinjer for drikkevarer.\n\n"
            "Arbeidene omfattet fjerning av 1.200 m² gulvareal (saging og pigging), oppgraving og legging av "
            "nytt avløpssystem, nytt spesialgulv med fliser og epoksy, konstruktiv riving av gangbru med "
            "hulldekker samt montasje av 3 stk. brannporter.\n\n"
            "Alle arbeider ble gjennomført mens matvareproduksjon pågikk for fullt i tilstøtende lokaler. "
            "Det ble etablert tett produksjonstelt og strenge sluse-, renholds-, hygiene- og HMS-rutiner "
            "for å forhindre enhver forurensning eller driftsstans."
        ),
        "role_description": "",
    },
}

# Field-level post-parse overrides for multi-line titles, multi-part areas, or typos in originals
FIELD_OVERRIDES: Dict[str, Dict[str, Any]] = {
    "hoberg skole": {
        "name": "HOBERG SKOLE",
        "location": "STANGE",
        "type": "Skole",
    },
    "nannestad bokollektiv for demente": {
        "name": "NANNESTAD BOKOLLEKTIV FOR PERSONER MED DEMENS",
        "location": "NANNESTAD",
        "client": "Nannestad kommune",
        "type": "Omsorgsbolig",
    },
    "leirsundveien omsorgsboliger": {
        "name": "LEIRSUNDVEIEN OMSORGSBOLIGER",
        "location": "LILLESTRØM",
        "area_m2": 1300,
        "area_unit": "BRA",
        "contract_value_mnok": 58.1,
    },
    "saga terrasse 3": {
        "name": "SAGA TERRASSE (BT 3)",
        "location": "JESSHEIM",
        "client": "Jessheim Byutvikling AS",
    },
    "saga terrasse 4": {
        "name": "SAGA TERRASSE 4",
        "location": "JESSHEIM",
        "type": "Bolig og næring",
        "performed_by": "ØMF Romerike Kongsvinger AS",
        "area_m2": 10500,
    },
    "osl 21 dhas": {
        "name": "OSL 21 DHAS (DIGIPLEX DATASENTER)",
        "location": "INDRE ØSTFOLD",
        "area_m2": None,
        "area_unit": "BTA",
    },
    "osl unsø": {
        "name": "OSL UNSØ (RÅBYGG / TETT BYGG)",
        "area_m2": 29800,
        "area_unit": "BTA",
    },
    "landbruksveien": {
        "name": "LANDBRUKSVEIEN 3",
        "location": "LILLEHAMMER",
        "area_m2": 2600,
        "area_unit": "BRA",
    },
    "verket hotell og boliger": {
        "name": "VERKET HOTELL OG BOLIGER (BT 1)",
        "location": "MOSS",
        "type": "Hotell",
        "area_m2": 17914,
        "area_unit": "BRA",
        "certification": "BREEAM-NOR Very Good",
    },
    "innlandet science park - kongsvinger": {
        "name": "INNLANDET SCIENCE PARK (HØGSKOLEBYGGET BT 2)",
        "location": "KONGSVINGER",
        "type": "Kontor",
        "certification": "BREEAM-NOR Very Good",
    },
    "malmskriverveien 16 - entra": {
        "name": "MALMSKRIVERVEIEN 16",
        "location": "BÆRUM",
        "type": "Kontor",
    },
    "kontrakt nr c02939": {
        "name": "KONTRAKT NR. C02939 (GRADERT PROSJEKT)",
        "location": "ØSTLANDET",
        "type": "Offentlig",
    },
    "nordre tangen gård": {
        "type": "Spesialbygg",
    },
    "øvre vilberg gård": {
        "name": "ØVRE VILBERG GÅRD – STALL OG RIDEANLEGG",
        "type": "Spesialbygg",
    },
    "eda og eidskog politistasjon": {
        "time_frame": "2023 – 2024",
        "relevance": (
            "Politistasjon med krevende tekniske anlegg og strenge krav til HMS og kvalitet. "
            "Vinner av Statsbyggs SHA-pris «Den gylne hjelm» i 2024."
        ),
    },
    "ridabu barnehage": {
        "location": "HAMAR",
    },
}


@dataclass
class ProjectSourceSpec:
    key: str
    display_folder: str
    files: List[Path] = field(default_factory=list)
    is_rot_folder: bool = False
    existing_db_id: Optional[int] = None


def load_excel_metadata(xlsx_path: Path) -> Dict[str, Dict[str, str]]:
    if not xlsx_path.exists():
        return {}
    out: Dict[str, Dict[str, str]] = {}
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    with zipfile.ZipFile(xlsx_path) as z:
        sst: List[str] = []
        if "xl/sharedStrings.xml" in z.namelist():
            sroot = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in sroot.findall("m:si", ns):
                sst.append("".join(t.text or "" for t in si.findall(".//m:t", ns)))
        if "xl/worksheets/sheet2.xml" not in z.namelist():
            return {}
        wroot = ET.fromstring(z.read("xl/worksheets/sheet2.xml"))
        headers: List[str] = []
        for row in wroot.findall(".//m:row", ns):
            cell_map: Dict[int, str] = {}
            for c in row.findall("m:c", ns):
                ref = c.attrib.get("r", "A1")
                col_letters = "".join(ch for ch in ref if ch.isalpha())
                col_idx = 0
                for ch in col_letters:
                    col_idx = col_idx * 26 + (ord(ch.upper()) - ord("A") + 1)
                col_idx -= 1
                t = c.attrib.get("t")
                v = c.find("m:v", ns)
                val = ""
                if v is not None and v.text is not None:
                    val = sst[int(v.text)] if t == "s" else v.text
                cell_map[col_idx] = nfc(val).strip()
            if not cell_map:
                continue
            max_col = max(cell_map.keys())
            vals = [cell_map.get(i, "") for i in range(max_col + 1)]
            if not headers and any("Prosjektnavn" in x for x in vals):
                headers = vals
                continue
            if not headers or not vals[0]:
                continue
            rec = {
                headers[i] if i < len(headers) and headers[i] else f"col_{i}": vals[i]
                for i in range(len(vals))
                if vals[i]
            }
            out[norm_key(vals[0])] = rec

    alias_map = {
        "kløfta barnehage": "kløfta barnehage",
        "kongsvinger ungdomsskole": "kongsvinger ungdomsskole",
        "arenarena": "arenarena",
        "bnh birger n haug": "bnh birger n haug",
        "grindvold omsorgsboliger": "grindvold omsorgsbolig",
        "unsø gardermoen": "osl unsø",
        "the plus - vestre": "the plus",
        "skjettentoppen": "skjettentoppen",
        "haugekvartalet": "haugekvartalet",
        "glommengata 3": "glommengata 3",
        "innlandet science park": "innlandet science park - kongsvinger",
        "leirsundveien omsorgsbolig": "leirsundveien omsorgsboliger",
        "løvenskiold terrasse": "løvenskiold terrasse",
        "nannestad bokollektiv": "nannestad bokollektiv for demente",
        "oslo finerfabrikk": "oslo finerfabrikk",
        "råholt barneskole": "råholt barneskole",
        "volla skole": "volla skole",
        "østlandsterminalen posten": "østlandsterminalen posten",
    }
    return {alias_map.get(k, k): rec for k, rec in out.items()}


def discover_project_specs() -> List[ProjectSourceSpec]:
    specs_by_key: Dict[str, ProjectSourceSpec] = {}
    for dirpath, _dirnames, filenames in os.walk(SOURCE_ROOT):
        rel = nfc(os.path.relpath(dirpath, SOURCE_ROOT))
        if rel == ".":
            continue
        valid_files = [
            Path(dirpath) / fn
            for fn in sorted(filenames)
            if not fn.startswith(".")
            and Path(fn).suffix.lower() in {".pdf", ".doc", ".docx"}
        ]
        if not valid_files:
            continue

        is_rot = rel.startswith("ROT-prosjekter/")
        leaf_name = rel.split("/")[-1]
        base_key = norm_key(leaf_name)

        if base_key == "favn":
            for fp in valid_files:
                fn_low = nfc(fp.name).lower()
                sub_key = "favn::klyngetun" if "klyngetun" in fn_low else "favn::rekketun"
                specs_by_key[sub_key] = ProjectSourceSpec(
                    key=sub_key,
                    display_folder=f"Favn / {nfc(fp.stem)}",
                    files=[fp],
                    is_rot_folder=False,
                    existing_db_id=EXISTING_DB_MAP.get(sub_key),
                )
            continue

        if base_key in specs_by_key:
            existing_spec = specs_by_key[base_key]
            existing_spec.files.extend(valid_files)
            existing_spec.is_rot_folder = existing_spec.is_rot_folder or is_rot
        else:
            specs_by_key[base_key] = ProjectSourceSpec(
                key=base_key,
                display_folder=rel,
                files=list(valid_files),
                is_rot_folder=is_rot,
                existing_db_id=EXISTING_DB_MAP.get(base_key),
            )

    for spec in specs_by_key.values():
        seen_hashes = set()
        unique_files: List[Path] = []
        for fp in sorted(spec.files, key=lambda p: (len(str(p)), nfc(p.name))):
            digest = hashlib.md5(fp.read_bytes()).hexdigest()
            if digest not in seen_hashes:
                seen_hashes.add(digest)
                unique_files.append(fp)
        spec.files = unique_files

    return sorted(specs_by_key.values(), key=lambda s: s.key)


def is_attest_or_cert_filename(name: str) -> bool:
    low = nfc(name).lower()
    return any(k in low for k in ("attest", "sertifikat"))


def extract_word_text(path: Path) -> str:
    try:
        res = subprocess.run(
            ["textutil", "-convert", "txt", "-stdout", str(path)],
            capture_output=True,
            text=True,
            timeout=20,
            check=False,
        )
        return nfc(res.stdout).strip()
    except Exception:
        return ""


def extract_pdf_clean(path: Path, is_attest: bool) -> str:
    out: List[str] = []
    try:
        with pdfplumber.open(str(path)) as pdf:
            for pg in pdf.pages:
                if is_attest:
                    t = pg.extract_text() or ""
                    if t.strip():
                        out.append(nfc(t).strip())
                else:
                    w, h = pg.width, pg.height
                    top = pg.crop((0, 0, w, min(h, 195))).extract_text() or ""
                    left_page = pg.filter(
                        lambda obj: obj.get("top", 0) >= 180
                        and obj.get("bottom", 0) <= h - 48
                        and obj.get("x0", 0) < w * 0.605
                    )
                    right_page = pg.filter(
                        lambda obj: obj.get("top", 0) >= 180
                        and obj.get("bottom", 0) <= h - 48
                        and obj.get("x0", 0) >= w * 0.605
                    )
                    lt = (left_page.extract_text() or "").strip()
                    rt = (right_page.extract_text() or "").strip()
                    if len(lt + rt) > 60:
                        out.append(
                            f"[TOPP]\n{nfc(top).strip()}\n[VENSTRE]\n{nfc(lt)}\n[HØYRE]\n{nfc(rt)}"
                        )
                    else:
                        fb = (pg.extract_text() or "").strip()
                        if fb:
                            out.append(nfc(fb))
    except Exception as e:
        print(f"  [WARN] PDF text extraction warning on {path.name}: {e}")
    return "\n\n".join(out)


TYPE_NORMALIZATION = {
    "barneskole": "Skole",
    "ungdomsskole": "Skole",
    "videregående skole": "Skole",
    "skole": "Skole",
    "undervisningsbygg": "Skole",
    "undervisning": "Skole",
    "barnehage": "Barnehage",
    "bolig": "Bolig",
    "boliger": "Bolig",
    "leiligheter": "Bolig",
    "boligblokker": "Bolig",
    "bolig og næring": "Bolig og næring",
    "bolig med næring": "Bolig og næring",
    "boliger med næringsdel": "Bolig og næring",
    "bolig/næring": "Bolig og næring",
    "næring og bolig": "Bolig og næring",
    "hotell og bolig": "Hotell",
    "hotell og boliger": "Hotell",
    "hotell og boliger med nærng": "Hotell",
    "hotell og boliger med næring": "Hotell",
    "hotell": "Hotell",
    "fritidsleiligheter": "Fritidsleiligheter",
    "omsorgsbolig": "Omsorgsbolig",
    "omsorgsboliger": "Omsorgsbolig",
    "ombygging omsorgsboliger": "Omsorgsbolig",
    "bokollektiv": "Omsorgsbolig",
    "sykehjem": "Helse og omsorg",
    "helsebygg": "Helse og omsorg",
    "helse og omsorg": "Helse og omsorg",
    "kontor": "Kontor",
    "kontorbygg": "Kontor",
    "kontor og undervisning": "Kontor",
    "administrasjonsbygg": "Kontor",
    "kontor og lager": "Næring",
    "næring": "Næring",
    "næringsbygg": "Næring",
    "næring /butikk": "Forretningsbygg",
    "næring/ forretning": "Forretningsbygg",
    "forretningsbygg": "Forretningsbygg",
    "kjøpesenter": "Forretningsbygg",
    "butikk": "Forretningsbygg",
    "logistikk": "Logistikkbygg",
    "logistikkbygg": "Logistikkbygg",
    "lager og logistikk": "Logistikkbygg",
    "terminal": "Logistikkbygg",
    "industri": "Industri og miljøbygg",
    "industribygg": "Industri og miljøbygg",
    "produksjonsbygg": "Industri og miljøbygg",
    "vannverk": "Industri og miljøbygg",
    "brannstasjon": "Brannstasjon",
    "politistasjon": "Politistasjon",
    "flyplassterminal": "Flyplassterminal",
    "kaserne": "Offentlig",
    "forlegning": "Offentlig",
    "befalsforlegning": "Offentlig",
    "offentlig": "Offentlig",
    "offentlig bygg": "Offentlig",
    "gradert informasjon": "Offentlig",
    "kulturbygg": "Offentlig",
    "idrettsbygg": "Idrettsanlegg",
    "idrettshall": "Idrettsanlegg",
    "stall og rideanlegg": "Spesialbygg",
    "driftsbygninger": "Spesialbygg",
}


def normalize_project_type(raw_type: str, full_text: str) -> str:
    rt = (raw_type or "").strip()
    low = rt.lower().strip(" .:/-")
    if low in TYPE_NORMALIZATION:
        return TYPE_NORMALIZATION[low]
    for k, v in TYPE_NORMALIZATION.items():
        if low and k in low:
            return v
    ft_low = full_text.lower()
    if "barnehage" in ft_low:
        return "Barnehage"
    if "skole" in ft_low:
        return "Skole"
    if "omsorgsbolig" in ft_low or "sykehjem" in ft_low or "demente" in ft_low:
        return "Omsorgsbolig"
    if "hotell" in ft_low:
        return "Hotell"
    if "logistikk" in ft_low or "lagerbygg" in ft_low:
        return "Logistikkbygg"
    if "vannverk" in ft_low or "møbelfabrikk" in ft_low:
        return "Industri og miljøbygg"
    if "leilighet" in ft_low or "bolig" in ft_low:
        return "Bolig"
    return rt.capitalize() if rt and len(rt) < 28 else "Næring"


def heal_hyphenation_and_whitespace(text: str) -> str:
    if not text:
        return ""
    s = nfc(text)
    s = s.replace("\u2028", "\n").replace("\r\n", "\n").replace("\r", "\n").replace("\xad", "")
    s = re.sub(r"([a-zæøåA-ZÆØÅ])-\s*\n\s*([a-zæøå])", r"\1\2", s)
    s = re.sub(
        r"([a-zæøå])-\s+([a-zæøå]{2,})",
        lambda m: m.group(1) + m.group(2)
        if m.group(1) + m.group(2) not in {"i-og", "på-og"}
        else m.group(0),
        s,
    )
    return s.strip()


def split_paragraphs_clean(lines: List[str]) -> str:
    paras: List[str] = []
    cur: List[str] = []
    for ln in lines:
        s = ln.strip()
        if not s:
            if cur:
                paras.append(" ".join(cur))
                cur = []
            continue
        cur.append(s)
    if cur:
        paras.append(" ".join(cur))
    cleaned: List[str] = []
    for p in paras:
        p = re.sub(r"\s+", " ", p).strip()
        p = re.sub(r"\s+([,.;:!?])", r"\1", p)
        if p:
            cleaned.append(p)
    return "\n\n".join(cleaned)


HEADER_STOP_PATTERNS = [
    ("type", re.compile(r"^(?:prosjekttype|type)\s*:?$", re.I)),
    ("time_frame", re.compile(r"^(?:tid for utførelse|tidsrom|byggeperiode|tidspunkt)\s*:?$", re.I)),
    ("contract_type", re.compile(r"^(?:entrepriseform|kontraktsform|entreprise)\s*:?$", re.I)),
    ("performed_by", re.compile(r"^(?:utført av|u ørt av)\s*:?$", re.I)),
    ("area", re.compile(r"^(?:volum/areal.*|areal|størrelse)\s*:?$", re.I)),
    ("value", re.compile(r"^(?:kontraktsverdi.*|kontraktssum.*|verdi.*)\s*:?$", re.I)),
    ("client_block", re.compile(r"^(?:oppdragsgiver/kontakt|oppdragsgiver|byggherre)\s*:?$", re.I)),
    ("role", re.compile(r"^(?:firmaets rolle(?: i prosjektet)?|vår rolle)\s*:?$", re.I)),
    ("relevance", re.compile(r"^(?:relevans)\s*:?$", re.I)),
    ("challenges", re.compile(r"^(?:utfordringer)\s*:?$", re.I)),
]


def match_header_key(line: str) -> Optional[str]:
    s = line.strip()
    for key, pat in HEADER_STOP_PATTERNS:
        if pat.match(s):
            return key
    return None


def parse_area(area_text: str) -> Tuple[Optional[int], str]:
    if not area_text:
        return None, "BRA"
    # Deduplicate identical lines (from 2-page Word docs)
    dedup_lines = list(dict.fromkeys(ln.strip() for ln in area_text.splitlines() if ln.strip()))
    area_text = "\n".join(dedup_lines)
    unit = "BTA" if "bta" in area_text.lower() else "BRA"
    # Prefer Bygningsmasse if Tomteareal is also mentioned
    b_match = re.search(r"bygningsmasse\s*:\s*(\d[\d\.\s]*)\s*(?:m2|m²|kvm)", area_text, flags=re.I)
    if b_match:
        d = re.sub(r"\D", "", b_match.group(1))
        if d and int(d) > 0:
            return int(d), unit

    m2_matches = re.findall(r"(\d[\d\.\s]*)\s*(?:m2|m²|kvm)", area_text, flags=re.I)
    nums = [int(re.sub(r"\D", "", raw)) for raw in m2_matches if re.sub(r"\D", "", raw)]
    nums = [n for n in nums if n > 0]
    if len(nums) >= 2 and "totalt" not in area_text.lower():
        return sum(nums), unit
    if nums:
        return nums[0], unit
    digits = re.sub(r"\D", "", area_text.splitlines()[0])
    if digits and int(digits) > 0:
        return int(digits), unit
    return None, unit


def parse_mnok(val_text: str, excel_rec: Optional[Dict[str, str]]) -> Optional[float]:
    if val_text:
        lines = [ln.strip() for ln in val_text.splitlines() if ln.strip()]
        mnok_nums: List[float] = []
        for ln in lines:
            for m in re.finditer(r"(\d+(?:[.,]\d+)?)\s*(?:mnok|mill|m\b)?", ln, flags=re.I):
                raw_n = m.group(1).replace(",", ".")
                prefix = ln[: m.start()].lower().strip()
                if prefix.endswith(("bt", "bt.", "trinn", "byggetrinn")):
                    continue
                v = float(raw_n)
                if v > 10000:
                    v = v / 1_000_000.0
                if v > 0:
                    mnok_nums.append(v)
        if mnok_nums:
            if re.search(r"\b(?:bt\.?\s*1|byggetrinn\s*1)\b", val_text, flags=re.I) and len(mnok_nums) > 1:
                return round(sum(mnok_nums), 1)
            return round(mnok_nums[0], 1)

    if excel_rec and excel_rec.get("Kontraktssum"):
        try:
            v = float(re.sub(r"[^\d.]", "", excel_rec["Kontraktssum"]))
            if v > 10000:
                v = v / 1_000_000.0
            if v > 0:
                return round(v, 1)
        except Exception:
            pass
    return None


def parse_client_contact(block_text: str) -> Tuple[str, str, str, str]:
    if not block_text:
        return "", "", "", ""
    joined = heal_hyphenation_and_whitespace(block_text)
    compact_for_email = re.sub(r"(@[A-Za-z0-9._-]+)\s*\n\s*([a-z]{2,}\.[a-z]{2,})", r"\1\2", joined)
    email_m = re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", compact_for_email)
    email = email_m.group(0).lower() if email_m else ""

    phone_m = re.search(r"(?:tlf\.?|telefon:?|t\.?|m\.?)\s*(\+?\d[\d\s]{6,14}\d)", joined, flags=re.I)
    if not phone_m:
        phone_m = re.search(r"(\b[49]\d{2}\s?\d{2}\s?\d{3}\b|\b\d{2}\s?\d{2}\s?\d{2}\s?\d{2}\b)", joined)
    phone = re.sub(r"\s+", " ", phone_m.group(1)).strip() if phone_m else ""

    clean_lines: List[str] = []
    for ln in [x.strip() for x in joined.splitlines() if x.strip()]:
        if re.match(r"^ø\.?m\.?\s*fjeld\s*//?\s*omfjeld\.no", ln, flags=re.I) or ln.lower() == "omfjeld.no":
            continue
        clean_lines.append(ln)

    client = ""
    contact = ""
    if clean_lines:
        first = re.sub(r"^byggherre\s*:\s*", "", clean_lines[0], flags=re.I).strip()
        if re.search(r"\bv\s*/\s*$", first, flags=re.I):
            client = re.sub(r"\bv\s*/\s*$", "", first, flags=re.I).strip()
            if len(clean_lines) > 1:
                contact = clean_lines[1]
        elif re.search(r"\bv\s*/\s*|\bv\s+(?=[A-ZÆØÅ])", first):
            parts = re.split(r"\bv\s*/\s*|\bv\s+(?=[A-ZÆØÅ])", first, maxsplit=1)
            client = parts[0].strip().rstrip(",")
            contact = parts[1].strip() if len(parts) > 1 else ""
        else:
            client = first
            for ln in clean_lines[1:]:
                if re.match(r"^(?:v\s*/?|/|kontaktperson:?|byggherres representant:?)", ln, flags=re.I):
                    contact = re.sub(
                        r"^(?:v\s*/?|/|kontaktperson:?|byggherres representant:?)\s*",
                        "",
                        ln,
                        flags=re.I,
                    ).strip()
                    break
                if not any(k in ln.lower() for k in ("tlf", "telefon", "epost", "e-post", "@")) and not re.search(r"\d{5,}", ln):
                    if not contact:
                        contact = ln

    contact = re.sub(r"\(.*?\)", "", contact)
    contact = re.split(r"(?:tlf\.?|telefon|t\.|epost|e-post|//)", contact, flags=re.I)[0]
    contact = contact.strip(" /,;:-(")
    client = client.strip(" /,;:-")
    return client, contact, phone, email


def extract_certification(full_text: str, excel_rec: Optional[Dict[str, str]]) -> str:
    certs: List[str] = []
    low = full_text.lower()
    if "breeam" in low:
        if "outstanding" in low:
            certs.append("BREEAM-NOR Outstanding")
        elif "excellent" in low:
            certs.append("BREEAM-NOR Excellent")
        elif "very good" in low:
            certs.append("BREEAM-NOR Very Good")
        elif "good" in low:
            certs.append("BREEAM-NOR Good")
        else:
            certs.append("BREEAM-NOR")
    elif excel_rec:
        for v in excel_rec.values():
            if v in {"Very Good", "Excellent", "Outstanding", "Good"}:
                certs.append(f"BREEAM-NOR {v}")
                break

    if "svanemerk" in low:
        certs.append("Svanemerket")
    if "futurebuilt" in low or "futurebuild" in low or "plusshus" in low:
        certs.append("FutureBuilt / Plusshus")
    elif "passivhus" in low:
        certs.append("Passivhus")
    return ", ".join(certs)


def classify_structured_tags(rec: Dict[str, Any], is_rot: bool, full_text: str) -> Tuple[List[int], List[str]]:
    low = full_text.lower()
    tids: List[int] = []

    def add(tid: int):
        if tid not in tids:
            tids.append(tid)

    if any(w in low for w in ("trang tomt", "trang byggetomt", "sentrumsnær", "midt i sentrum", "krevende tomt")):
        add(1)
    if any(w in low for w in ("trafikk", "offentlig vei", "kollektiv", "jernbane")):
        add(4)
    if any(w in low for w in ("full drift", "ordinær drift", "pågående", "i drift under", "mens det har vært drift", "mens produksjon")):
        add(8)
    if any(w in low for w in ("omsorgsbehov", "demente", "demens", "sykehjem", "pasient", "beboere")):
        add(9)
    if any(w in low for w in ("støy", "arbeidstid")):
        add(10)
    if any(w in low for w in ("hygiene", "renslighet", "rent bygg", "produksjonstelt", "rene og urene", "vannverk")):
        add(12)
    if any(w in low for w in ("nabo", "sentrum", "tettbygd")):
        add(13)
    if any(w in low for w in ("kvikkleire", "usikre grunnforhold", "krevende grunnforhold", "stålkjernepeler", "friksjonspeler", "peler", "ischebeck", "ischebekk")):
        add(15)
    if any(w in low for w in ("spunt", "grunnvann", "vanntett")):
        add(16)
    if any(w in low for w in ("forurens", "miljøsanering")):
        add(17)
    if "sprengning" in low:
        add(18)
    if any(w in low for w in ("skrånet terreng", "skråning", "store terreng", "40.000 kubikkmeter")):
        add(20)
    if is_rot or any(w in low for w in ("rehabilitering", "ombygging", "tilbygg", "påbygg", "transformert", "eksisterende")):
        add(23)
    if any(w in low for w in ("riving", "sanering", "pigget", "pigging", "asbest")):
        add(24)
    if any(w in low for w in ("verneverdig", "antikvar", "fredet", "kulturminne", "bevaring")):
        add(25)
    if any(w in low for w in ("sideentreprise", "samspill", "grensesnitt")):
        add(28)
    if any(w in low for w in ("høyspent", "fjernvarme", "420kva", "420 kva", "brønnpark", "energibrønn", "fiberkabel", "va-anlegg", "va anlegg")):
        add(29)
    if any(w in low for w in ("kjølemaskiner", "datalagring", "datasenter", "vannbehandlingsanlegg")):
        add(33)
    if any(w in low for w in ("sikkerhetskrav", "flyplass", "avinor", "forsvarsbygg", "leir", "kaserne", "politistasjon", "sikkerhetsgjerde", "gradert")):
        add(34)
    if any(w in low for w in ("senter i full drift", "publikum", "kjøpesenter")):
        add(35)
    if any(w in low for w in ("420kva", "420 kva", "høyspent", "jernbane", "bane nor")):
        add(37)
    if any(w in low for w in ("plasstøpt", "vanntett betong", "selvbærende dekke")):
        add(39)
    if any(w in low for w in ("prefab", "elementer", "hulldekker", "massivtre", "limtre", "lett-tak", "stålbygg", "sandwich")):
        add(40)
    if any(w in low for w in ("p-kjeller", "parkeringskjeller", "underetasje", "kjeller")):
        add(42)
    if any(w in low for w in ("breeam", "passivhus", "solcelle", "fossilfri", "plusshus", "svanemerk", "fornybar", "miljø")):
        add(43)
    if any(w in low for w in ("byggetrinn", "etappe", "deloverlevering")):
        add(46)

    if len(tids) < 2:
        if "totalentreprise" in (rec.get("contract_type") or "").lower():
            add(47)
        if (rec.get("area_m2") or 0) >= 5000:
            add(3)
        if len(tids) < 2:
            add(40)

    adhoc: List[str] = []
    ct = rec.get("contract_type") or ""
    if "samspill" in ct.lower() or "samspill" in low:
        adhoc.append("Samspill")
    if "totalentreprise" in ct.lower():
        adhoc.append("Totalentreprise")
    elif "hovedentreprise" in ct.lower():
        adhoc.append("Hovedentreprise")
    elif "generalentreprise" in ct.lower():
        adhoc.append("Generalentreprise")

    if is_rot or any(w in low for w in ("rehabilitering", "ombygging")):
        adhoc.append("Rehabilitering / Ombygging")
    else:
        adhoc.append("Nybygg")

    if "massivtre" in low:
        adhoc.append("Massivtre")
    if rec.get("certification"):
        adhoc.append(rec["certification"].split(",")[0])
    if "solcelle" in low:
        adhoc.append("Solceller")

    return tids[:6], adhoc[:5]


def parse_project_spec(spec: ProjectSourceSpec, excel_map: Dict[str, Dict[str, str]]) -> Dict[str, Any]:
    if spec.key in CURATED_RECORDS:
        rec = dict(CURATED_RECORDS[spec.key])
        rec.setdefault("relevance", "")
        rec.setdefault("challenges", "")
        full_txt = (
            f"{rec['name']} {rec['description']} {rec.get('role_description', '')} "
            f"{rec.get('certification', '')} {rec.get('contract_type', '')}"
        )
        tids, adhoc = classify_structured_tags(rec, spec.is_rot_folder, full_txt)
        rec["structured_tag_ids"] = tids
        rec["ad_hoc_tags"] = adhoc
        return rec

    excel_rec = excel_map.get(spec.key) or {}
    w_ref_chunks: List[str] = []
    p_ref_chunks: List[str] = []
    att_chunks: List[str] = []

    for fp in spec.files:
        fn = nfc(fp.name)
        if "løremnskog" in fn.lower():
            continue
        is_att = is_attest_or_cert_filename(fn)
        if fp.suffix.lower() in {".doc", ".docx"}:
            t = extract_word_text(fp)
            if is_att:
                att_chunks.append(t)
            else:
                w_ref_chunks.append(t)
        elif fp.suffix.lower() == ".pdf":
            t = extract_pdf_clean(fp, is_att)
            if is_att:
                att_chunks.append(t)
            else:
                p_ref_chunks.append(t)

    w_ref = heal_hyphenation_and_whitespace("\n".join(w_ref_chunks))
    p_ref = heal_hyphenation_and_whitespace("\n".join(p_ref_chunks))
    att_txt = heal_hyphenation_and_whitespace("\n".join(att_chunks))

    primary_text = w_ref if len(w_ref) >= 180 else p_ref

    title_cand = ""
    loc_cand = ""
    sections: Dict[str, List[str]] = {
        "desc": [],
        "type": [],
        "time_frame": [],
        "contract_type": [],
        "performed_by": [],
        "area": [],
        "value": [],
        "client_block": [],
        "role": [],
        "relevance": [],
        "challenges": [],
    }

    if "[TOPP]" in p_ref and "[VENSTRE]" in p_ref and "[HØYRE]" in p_ref:
        top_part = p_ref.split("[TOPP]", 1)[1].split("[VENSTRE]", 1)[0]
        top_lines = [
            ln.strip()
            for ln in top_part.splitlines()
            if ln.strip()
            and "prosjektreferanse" not in ln.lower()
            and "omfjeld.no" not in ln.lower()
            and not re.match(r"^ø\.?m\.?\s*fjeld\s*$", ln.strip(), flags=re.I)
        ]
        if len(top_lines) >= 2:
            loc_cand = top_lines[-1]
            title_cand = " ".join(top_lines[:-1])
        elif len(top_lines) == 1:
            title_cand = top_lines[0]

    work_text = primary_text
    if "[VENSTRE]" in work_text and "[HØYRE]" in work_text:
        work_text = work_text.split("[VENSTRE]", 1)[1].replace("[HØYRE]", "\n")

    cleaned_top_lines: List[str] = []
    for ln in [x.strip() for x in work_text.splitlines()]:
        if ln.upper() == "PROSJEKTREFERANSE":
            continue
        if "gaupevegen 4" in ln.lower() or re.search(r"//\s*omfjeld\.no", ln, flags=re.I):
            continue
        if re.match(r"^ø\.?m\.?\s*fjeld\s*/\s*omfjeld\.no", ln, flags=re.I):
            continue
        cleaned_top_lines.append(ln)

    if not title_cand or not loc_cand:
        non_empty = [ln for ln in cleaned_top_lines if ln]
        if len(non_empty) >= 2:
            if not title_cand:
                title_cand = non_empty[0]
            if not loc_cand and len(non_empty[1]) < 45 and not non_empty[1].endswith("."):
                loc_cand = non_empty[1]

    cur_sec = "desc"
    skipped_header_count = 0
    for ln in cleaned_top_lines:
        if not ln:
            sections[cur_sec].append("")
            continue
        if cur_sec == "desc" and skipped_header_count < 3:
            if title_cand and ln.upper() == title_cand.upper():
                skipped_header_count += 1
                continue
            if loc_cand and ln.upper() == loc_cand.upper():
                skipped_header_count += 1
                continue
            if ln.upper() in {
                spec.display_folder.split("/")[-1].upper(),
                "BESKRIVELSE",
                "PROSJEKTBESKRIVELSE",
                "OM PROSJEKTET",
            }:
                skipped_header_count += 1
                continue

        hkey = match_header_key(ln)
        if hkey:
            cur_sec = hkey
            continue

        inline_matched = False
        for key_name, pat_prefix in [
            ("performed_by", r"^(?:utført av|u ørt av)\s*:\s*(.+)$"),
            ("type", r"^(?:prosjekttype|type)\s*:\s*(.+)$"),
            ("time_frame", r"^(?:tid for utførelse|tidsrom|byggeperiode)\s*:\s*(.+)$"),
            ("contract_type", r"^(?:entrepriseform|entreprise)\s*:\s*(.+)$"),
            ("area", r"^(?:volum/areal.*|areal)\s*:\s*(.+)$"),
            ("value", r"^(?:kontraktsverdi[^:]*|kontraktssum[^:]*)\s*:\s*(.+)$"),
        ]:
            m_in = re.match(pat_prefix, ln, flags=re.I)
            if m_in:
                sections[key_name].append(m_in.group(1).strip())
                cur_sec = key_name
                inline_matched = True
                break
        if inline_matched:
            continue

        sections[cur_sec].append(ln)

    pdf_sections: Dict[str, List[str]] = {k: [] for k in sections}
    if "[HØYRE]" in p_ref:
        right_txt = p_ref.split("[HØYRE]", 1)[1]
        p_sec = "desc"
        for ln in [x.strip() for x in right_txt.splitlines()]:
            if not ln or re.match(r"^ø\.?m\.?\s*fjeld\s*/\s*omfjeld\.no", ln, flags=re.I):
                continue
            hk = match_header_key(ln)
            if hk:
                p_sec = hk
                continue
            pdf_sections[p_sec].append(ln)

    def get_sec_str(sec_name: str) -> str:
        val = "\n".join(x for x in sections[sec_name] if x).strip()
        if not val and pdf_sections.get(sec_name):
            val = "\n".join(x for x in pdf_sections[sec_name] if x).strip()
        return val

    raw_type = get_sec_str("type").splitlines()[0] if get_sec_str("type") else excel_rec.get("Prosjekttype", "")
    time_frame = get_sec_str("time_frame").splitlines()[0] if get_sec_str("time_frame") else excel_rec.get("Ferdigstilt (år)", "")
    contract_type = get_sec_str("contract_type").splitlines()[0] if get_sec_str("contract_type") else excel_rec.get("Entreprisemodell", "")
    performed_by = get_sec_str("performed_by").splitlines()[0] if get_sec_str("performed_by") else excel_rec.get("Region", "")

    area_str = get_sec_str("area")
    area_m2, area_unit = parse_area(area_str)
    if not area_m2 and excel_rec.get("Størrelse (areal)"):
        try:
            area_m2 = int(re.sub(r"\D", "", excel_rec["Størrelse (areal)"]))
        except Exception:
            pass

    val_str = get_sec_str("value")
    mnok = parse_mnok(val_str, excel_rec)

    client_block = get_sec_str("client_block")
    client, contact, phone, email = parse_client_contact(client_block)
    if (not client or not phone or not email) and pdf_sections.get("client_block"):
        p_client, p_contact, p_phone, p_email = parse_client_contact("\n".join(pdf_sections["client_block"]))
        client = client or p_client
        contact = contact or p_contact
        phone = phone or p_phone
        email = email or p_email
    if not client and excel_rec.get("Byggherre"):
        client = excel_rec["Byggherre"]

    if att_txt and (not contact or not phone or not email):
        _, _ac, a_phone, a_email = parse_client_contact(att_txt[-450:])
        phone = phone or a_phone
        email = email or a_email

    desc = split_paragraphs_clean(sections["desc"])
    desc_paras = desc.split("\n\n")
    dedup_paras: List[str] = []
    seen_p = set()
    for dp in desc_paras:
        pk = re.sub(r"\W+", "", dp.lower())[:80]
        if pk and pk not in seen_p:
            seen_p.add(pk)
            dedup_paras.append(dp)
    desc = "\n\n".join(dedup_paras)

    role_desc = split_paragraphs_clean(sections["role"])
    relevance = split_paragraphs_clean(sections["relevance"])
    challenges = split_paragraphs_clean(sections["challenges"])

    clean_title = (title_cand or spec.display_folder.split("/")[-1]).upper()
    clean_title = re.sub(r"\s+", " ", clean_title).strip()
    clean_loc = re.sub(r"\s+", " ", (loc_cand or "").upper()).strip()

    combined_all = f"{clean_title}\n{desc}\n{role_desc}\n{att_txt}\n{area_str}"
    proj_type = normalize_project_type(raw_type, combined_all)
    cert = extract_certification(combined_all, excel_rec)

    out: Dict[str, Any] = {
        "name": clean_title,
        "location": clean_loc or "ØSTLANDET",
        "type": proj_type,
        "time_frame": time_frame,
        "contract_type": contract_type or "Totalentreprise",
        "performed_by": performed_by or "Ø.M. Fjeld AS",
        "area_m2": area_m2,
        "area_unit": area_unit,
        "contract_value_mnok": mnok,
        "certification": cert,
        "client": client,
        "contact_person": contact,
        "contact_phone": phone,
        "contact_email": email,
        "description": desc,
        "role_description": role_desc,
        "relevance": relevance,
        "challenges": challenges,
    }

    if spec.key in FIELD_OVERRIDES:
        out.update(FIELD_OVERRIDES[spec.key])

    tids, adhoc = classify_structured_tags(out, spec.is_rot_folder, combined_all)
    out["structured_tag_ids"] = tids
    out["ad_hoc_tags"] = adhoc
    return out


# --- IMAGE EXTRACTION HELPERS ---

KNOWN_LOGO_SIZES = {
    (368, 212),
    (341, 198),
    (244, 141),
    (123, 71),
    (517, 188),
}


def is_logo_or_banner(pil_img: Image.Image) -> bool:
    w, h = pil_img.size
    if (w, h) in KNOWN_LOGO_SIZES:
        return True
    if w < 180 or h < 95:
        return True

    if w > 1600 and h < 460 and (w / max(h, 1)) > 5.0:
        rgb_arr = np.array(pil_img.convert("RGB"))
        mean_rgb = rgb_arr.mean(axis=(0, 1))
        std_rgb = rgb_arr.std(axis=(0, 1))
        if std_rgb.mean() < 30:
            return True
        if abs(mean_rgb[0] - 5) < 25 and abs(mean_rgb[1] - 86) < 30 and abs(mean_rgb[2] - 124) < 30:
            return True

    if pil_img.mode in ("RGBA", "LA") or "transparency" in pil_img.info:
        rgba = np.array(pil_img.convert("RGBA"))
        alpha = rgba[:, :, 3]
        transparent_ratio = (alpha < 25).mean()
        if transparent_ratio > 0.25:
            opaque_pixels = rgba[alpha >= 25][:, :3]
            if len(opaque_pixels) == 0:
                return True
            if opaque_pixels.mean() > 225 or opaque_pixels.std() < 38:
                return True

    gray = pil_img.convert("L")
    if gray.entropy() < 1.8:
        return True

    return False


def pil_to_clean_rgb(pil_img: Image.Image) -> Image.Image:
    if pil_img.mode == "RGBA":
        bg = Image.new("RGB", pil_img.size, (255, 255, 255))
        bg.paste(pil_img, mask=pil_img.split()[3])
        rgb = bg
    elif pil_img.mode != "RGB":
        rgb = pil_img.convert("RGB")
    else:
        rgb = pil_img

    w, h = rgb.size
    max_dim = 1920
    if max(w, h) > max_dim:
        scale = max_dim / float(max(w, h))
        rgb = rgb.resize((int(round(w * scale)), int(round(h * scale))), Image.LANCZOS)
    return rgb


def save_rgb_photo(rgb: Image.Image, prefix: str) -> str:
    IMG_OUT_DIR.mkdir(parents=True, exist_ok=True)
    safe_prefix = re.sub(r"[^a-z0-9]+", "_", prefix.lower()).strip("_")[:24]
    fname = f"ref_{safe_prefix}_{uuid.uuid4().hex[:10]}.jpg"
    out_path = IMG_OUT_DIR / fname
    rgb.save(str(out_path), format="JPEG", quality=88, optimize=True)
    return f"/static/uploaded_images/{fname}"


def extract_photos_for_new_project(spec: ProjectSourceSpec) -> List[str]:
    if spec.key in ATTEST_ONLY_KEYS:
        return []

    if spec.key in {"glør", "pellestova"}:
        pdf_file = spec.files[0]
        reader = PdfReader(str(pdf_file))
        comp = Image.open(BytesIO(reader.pages[0].images[0].data)).convert("RGB")
        if spec.key == "glør":
            boxes = [
                (364, 66, 604, 370),
                (95, 66, 348, 207),
                (95, 219, 348, 370),
            ]
        else:
            boxes = [
                (43, 90, 500, 374),
                (512, 91, 644, 178),
                (512, 189, 644, 275),
                (512, 287, 644, 374),
            ]
        return [save_rgb_photo(comp.crop(box), spec.key) for box in boxes]

    ref_pdfs = [
        fp
        for fp in spec.files
        if fp.suffix.lower() == ".pdf" and not is_attest_or_cert_filename(fp.name)
    ]
    ref_docxs = [
        fp
        for fp in spec.files
        if fp.suffix.lower() == ".docx"
        and not is_attest_or_cert_filename(fp.name)
        and "løremnskog" not in nfc(fp.name).lower()
    ]

    candidates: List[Tuple[int, Image.Image]] = []
    seen_img_hashes = set()

    if ref_pdfs:
        reader = PdfReader(str(ref_pdfs[0]))
        for page in reader.pages:
            for im_obj in page.images:
                try:
                    raw_bytes = im_obj.data
                    digest = hashlib.md5(raw_bytes).hexdigest()
                    if digest in seen_img_hashes:
                        continue
                    pil = Image.open(BytesIO(raw_bytes))
                    if is_logo_or_banner(pil):
                        continue
                    seen_img_hashes.add(digest)
                    rgb = pil_to_clean_rgb(pil)
                    candidates.append((rgb.size[0] * rgb.size[1], rgb))
                except Exception as e:
                    print(f"  [WARN] PDF image decode error in {spec.key}: {e}")

    if not candidates and ref_docxs:
        with zipfile.ZipFile(str(ref_docxs[0])) as z:
            for member in sorted(z.namelist()):
                if not member.startswith("word/media/"):
                    continue
                try:
                    raw_bytes = z.read(member)
                    digest = hashlib.md5(raw_bytes).hexdigest()
                    if digest in seen_img_hashes:
                        continue
                    pil = Image.open(BytesIO(raw_bytes))
                    if is_logo_or_banner(pil):
                        continue
                    seen_img_hashes.add(digest)
                    rgb = pil_to_clean_rgb(pil)
                    candidates.append((rgb.size[0] * rgb.size[1], rgb))
                except Exception as e:
                    print(f"  [WARN] DOCX image decode error in {spec.key}: {e}")

    candidates.sort(key=lambda item: item[0], reverse=True)
    return [save_rgb_photo(rgb, spec.key) for _area, rgb in candidates]


def ensure_attachments_linked(
    db, project: models.Project, files: List[Path]
) -> int:
    ATT_OUT_DIR.mkdir(parents=True, exist_ok=True)
    existing_names = {nfc(att.filename).lower() for att in project.attachments}
    added = 0

    for fp in files:
        clean_display_name = nfc(fp.name)
        if clean_display_name.lower() in existing_names:
            continue

        safe_name = re.sub(r"[^A-Za-z0-9._æøåÆØÅ-]+", "_", clean_display_name)
        unique_name = f"{uuid.uuid4().hex}_{safe_name}"
        dest = ATT_OUT_DIR / unique_name
        shutil.copy2(str(fp), str(dest))

        ext = fp.suffix.lower()
        ftype = "pdf" if ext == ".pdf" else ("word" if ext in {".doc", ".docx"} else "file")

        att = models.ProjectAttachment(
            project_id=project.id,
            filename=clean_display_name,
            file_path=f"/static/project_attachments/{unique_name}",
            file_type=ftype,
            upload_date=datetime.datetime.now().isoformat(),
        )
        db.add(att)
        existing_names.add(clean_display_name.lower())
        added += 1

    return added


def clean_str(val: Any) -> Optional[str]:
    if val is None:
        return None
    s = nfc(str(val)).strip()
    return s if s else None


def clean_contact_person(val: Any) -> Optional[str]:
    s = clean_str(val)
    if not s:
        return None
    s = re.sub(r"^(?:v/|v\s+|/)\s*", "", s, flags=re.IGNORECASE).strip().rstrip(",")
    return s or None


def clean_email(val: Any) -> Optional[str]:
    s = clean_str(val)
    if not s:
        return None
    s = re.sub(r"\s+", "", s).lower().strip("()/,;")
    return s if "@" in s else None


def canonicalize_project_fields(
    name: str, p_type: str, p_loc: str, p_by: str, p_contract: str
) -> Tuple[str, str, str, str]:
    up_name = (name or "").upper()
    t = clean_str(p_type) or "Næring"
    if (
        "BRANNSTASJON" in up_name
        or "BEREDSKAPSSENTER" in up_name
        or "POLITISTASJON" in up_name
        or t in ("Brannstasjon", "Politistasjon", "Beredskapsbygg")
    ):
        t = "Beredskapsbygg"
    elif t in ("Boliger", "Bolig"):
        t = "Bolig"
    elif t in ("Omsorgsbolig", "Ombygging omsorgsboliger", "Helse og omsorg"):
        t = "Helse og omsorg"
    elif t in ("Flyplassterminal", "Spesialbygg"):
        t = "Spesialbygg"

    loc = (clean_str(p_loc) or "ØSTLANDET").upper()
    loc_map = {
        "LILLESTRØM (FROGNER)": "LILLESTRØM",
        "SKJETTEN": "LILLESTRØM",
        "SØRUM": "LILLESTRØM",
        "GRESSVIK, FREDRIKSTAD": "FREDRIKSTAD",
        "KOLSÅS": "BÆRUM",
        "MAGNORMOEN": "EIDSKOG",
        "FENSTAD, NES": "NES",
        "RÅHOLT, EIDSVOLL": "EIDSVOLL",
        "NORESUND": "KRØDSHERAD",
    }
    loc = loc_map.get(loc, loc)

    by = clean_str(p_by)
    by_map = {
        "ØMF Romerike Kongsvinger": "ØMF Romerike Kongsvinger AS",
        "ØMF Asker Ringerike": "ØMF Asker Ringerike AS",
        "ØMF Hamar": "ØMF Hamar AS",
        "ØMF Østfold": "ØMF Østfold AS",
        "ØMF Wito": "ØMF Wito AS",
        "ØMF Wito (ByggCompaniet)": "ØMF Wito AS",
        "ØMF Asker Ringerike og ØMF Østfold": "ØMF Asker Ringerike AS / ØMF Østfold AS",
    }
    by = by_map.get(by, by)

    ct = clean_str(p_contract) or "Totalentreprise"
    ct_map = {
        "totalentreprise": "Totalentreprise",
        "Totalentreprise NS 8407.": "Totalentreprise",
        "Totalentreprise (delvis beskrevet)": "Totalentreprise",
        "Totalentreprise / NS 8405": "Totalentreprise",
        "Utførelsesentreprise (NS 8405)": "Utførelsesentreprise",
    }
    ct = ct_map.get(ct, ct)

    return t, loc, by, ct


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="Parse and validate all 67 projects without DB writes")
    args = parser.parse_args()

    excel_map = load_excel_metadata(SOURCE_ROOT / "Referanseliste prosjekter.xlsx")
    specs = discover_project_specs()
    print(f"Discovered {len(specs)} unique projects across '{SOURCE_ROOT}'.")

    parsed_records: Dict[str, Dict[str, Any]] = {}
    for spec in specs:
        parsed_records[spec.key] = parse_project_spec(spec, excel_map)

    if args.dry_run:
        for idx, spec in enumerate(specs, 1):
            r = parsed_records[spec.key]
            print(
                f"{idx:2d}. [db={str(spec.existing_db_id):4s}] {r['name'][:34]:34s} | "
                f"{r['location'][:15]:15s} | {r['type'][:18]:18s} | "
                f"m2={str(r['area_m2']):6s}({r['area_unit']}) | mnok={str(r['contract_value_mnok']):6s} | "
                f"client={(r['client'] or '')[:22]:22s} | files={len(spec.files)}"
            )
        return

    db = get_session_local()()
    try:
        valid_tag_ids = {t.id for t in db.query(models.Tag).all()}
        existing_by_id: Dict[int, models.Project] = {
            p.id: p for p in db.query(models.Project).all()
        }
        existing_by_norm_name: Dict[str, models.Project] = {
            norm_key(p.name): p for p in existing_by_id.values()
        }
        known_types = {pt.name for pt in db.query(models.ProjectType).all()}

        created_count = 0
        enriched_count = 0
        photos_extracted_count = 0
        attachments_added_count = 0

        for spec in specs:
            data = parsed_records[spec.key]
            explicit_overrides = {}
            if spec.key in CURATED_RECORDS:
                explicit_overrides.update(CURATED_RECORDS[spec.key])
            if spec.key in FIELD_OVERRIDES:
                explicit_overrides.update(FIELD_OVERRIDES[spec.key])

            p_name = re.sub(r"\s+", " ", clean_str(data.get("name")) or spec.display_folder.upper())
            p_loc = clean_str(data.get("location")) or "ØSTLANDET"
            p_type = clean_str(data.get("type")) or "Næring"
            p_time = clean_str(data.get("time_frame"))
            p_contract = clean_str(data.get("contract_type"))
            p_by = clean_str(data.get("performed_by"))
            p_area = data.get("area_m2")
            p_unit = clean_str(data.get("area_unit")) or "BRA"
            p_mnok = data.get("contract_value_mnok")
            p_cert = clean_str(data.get("certification"))
            p_client = clean_str(data.get("client"))
            p_contact = clean_contact_person(data.get("contact_person"))
            p_phone = clean_str(data.get("contact_phone"))
            p_email = clean_email(data.get("contact_email"))
            p_desc = clean_str(data.get("description"))
            p_role = clean_str(data.get("role_description"))
            p_rel = clean_str(data.get("relevance"))
            p_chal = clean_str(data.get("challenges"))

            stag_ids = [tid for tid in (data.get("structured_tag_ids") or []) if tid in valid_tag_ids]
            ad_hoc_tags = [clean_str(t) for t in (data.get("ad_hoc_tags") or []) if clean_str(t)]

            if p_type not in known_types:
                db.add(models.ProjectType(name=p_type))
                known_types.add(p_type)

            target_proj: Optional[models.Project] = None
            if spec.existing_db_id and spec.existing_db_id in existing_by_id:
                target_proj = existing_by_id[spec.existing_db_id]
            elif norm_key(p_name) in existing_by_norm_name:
                target_proj = existing_by_norm_name[norm_key(p_name)]

            if target_proj is not None:
                enriched_count += 1
                if "name" in explicit_overrides:
                    target_proj.name = p_name
                else:
                    target_proj.name = re.sub(r"\s+", " ", target_proj.name).strip()

                if "location" in explicit_overrides or not target_proj.location:
                    target_proj.location = p_loc.upper()
                if ("time_frame" in explicit_overrides or not target_proj.time_frame) and p_time:
                    target_proj.time_frame = p_time
                if not target_proj.contract_type and p_contract:
                    target_proj.contract_type = p_contract
                if not target_proj.performed_by and p_by:
                    target_proj.performed_by = p_by

                if "area_m2" in explicit_overrides or not target_proj.area_m2:
                    if p_area is not None:
                        target_proj.area_m2 = p_area
                if "area_unit" in explicit_overrides or not target_proj.area_unit:
                    target_proj.area_unit = p_unit
                if "contract_value_mnok" in explicit_overrides or not target_proj.contract_value_mnok:
                    if p_mnok is not None:
                        target_proj.contract_value_mnok = p_mnok

                if not target_proj.certification and p_cert:
                    target_proj.certification = p_cert
                if ("client" in explicit_overrides or not target_proj.client) and p_client:
                    target_proj.client = p_client

                if target_proj.contact_person:
                    target_proj.contact_person = clean_contact_person(target_proj.contact_person)
                if ("contact_person" in explicit_overrides or not target_proj.contact_person) and p_contact:
                    target_proj.contact_person = p_contact
                if ("contact_phone" in explicit_overrides or not target_proj.contact_phone) and p_phone:
                    target_proj.contact_phone = p_phone
                if ("contact_email" in explicit_overrides or not target_proj.contact_email) and p_email:
                    target_proj.contact_email = p_email

                # Heal soft-hyphens / hard line-wrap hyphens in existing description
                if p_desc and (
                    not target_proj.description
                    or "\xad" in (target_proj.description or "")
                    or re.search(r"-\n\s*[a-zæøå]", target_proj.description or "")
                ):
                    target_proj.description = p_desc

                if p_role and (
                    not target_proj.role_description
                    or re.search(r"-\n\s*[a-zæøå]", target_proj.role_description or "")
                ):
                    target_proj.role_description = p_role

                if ("relevance" in explicit_overrides or not target_proj.relevance) and p_rel:
                    target_proj.relevance = p_rel
                if not target_proj.challenges and p_chal:
                    target_proj.challenges = p_chal

                if not target_proj.structured_tags and stag_ids:
                    target_proj.structured_tags = (
                        db.query(models.Tag).filter(models.Tag.id.in_(stag_ids)).all()
                    )
                if not target_proj.tags and ad_hoc_tags:
                    target_proj.tags = ad_hoc_tags

                if not target_proj.images:
                    new_urls = extract_photos_for_new_project(spec)
                    photos_extracted_count += len(new_urls)
                    if new_urls:
                        target_proj.image_url = new_urls[0]
                        for u in new_urls:
                            db.add(models.ProjectImage(url=u, project_id=target_proj.id))

                attachments_added_count += ensure_attachments_linked(
                    db, target_proj, spec.files
                )
                db.commit()
            else:
                new_urls = extract_photos_for_new_project(spec)
                photos_extracted_count += len(new_urls)

                new_proj = models.Project(
                    name=p_name,
                    description=p_desc,
                    type=p_type,
                    location=p_loc,
                    time_frame=p_time,
                    relevance=p_rel,
                    challenges=p_chal,
                    contract_type=p_contract,
                    performed_by=p_by,
                    area_m2=p_area,
                    area_unit=p_unit,
                    contract_value_mnok=p_mnok,
                    certification=p_cert,
                    client=p_client,
                    contact_person=p_contact,
                    contact_phone=p_phone,
                    contact_email=p_email,
                    role_description=p_role,
                    image_url=new_urls[0] if new_urls else None,
                    tags=ad_hoc_tags,
                )
                if stag_ids:
                    new_proj.structured_tags = (
                        db.query(models.Tag).filter(models.Tag.id.in_(stag_ids)).all()
                    )

                db.add(new_proj)
                db.flush()

                for u in new_urls:
                    db.add(models.ProjectImage(url=u, project_id=new_proj.id))

                attachments_added_count += ensure_attachments_linked(
                    db, new_proj, spec.files
                )
                db.commit()
                db.refresh(new_proj)

                existing_by_id[new_proj.id] = new_proj
                existing_by_norm_name[norm_key(new_proj.name)] = new_proj
                created_count += 1

        # Harmonize canonical filter/sort fields across ALL projects & prune orphan ProjectType rows
        active_canonical_types = set()
        for proj in db.query(models.Project).all():
            c_type, c_loc, c_by, c_ct = canonicalize_project_fields(
                proj.name,
                proj.type or "",
                proj.location or "",
                proj.performed_by or "",
                proj.contract_type or "",
            )
            proj.type = c_type
            proj.location = c_loc
            if c_by:
                proj.performed_by = c_by
            if c_ct:
                proj.contract_type = c_ct
            active_canonical_types.add(c_type)
        db.flush()

        existing_type_rows = db.query(models.ProjectType).all()
        existing_type_names = set()
        for pt in existing_type_rows:
            if pt.name not in active_canonical_types or pt.name in existing_type_names:
                db.delete(pt)
            else:
                existing_type_names.add(pt.name)
        for c_type in sorted(active_canonical_types):
            if c_type not in existing_type_names:
                db.add(models.ProjectType(name=c_type))
        db.commit()

        total_db = db.query(models.Project).count()
        total_imgs = db.query(models.ProjectImage).count()
        total_atts = db.query(models.ProjectAttachment).count()
        print("\n=== IMPORT & ENRICHMENT COMPLETE ===")
        print(f"Total projects in DB       : {total_db}")
        print(f"New projects created       : {created_count}")
        print(f"Existing projects enriched : {enriched_count}")
        print(f"New photos extracted       : {photos_extracted_count} (Total DB images: {total_imgs})")
        print(f"New attachments linked     : {attachments_added_count} (Total DB attachments: {total_atts})")
    finally:
        db.close()


if __name__ == "__main__":
    main()
