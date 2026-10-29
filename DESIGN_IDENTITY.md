# DESIGN_IDENTITY.md — ØMF Prosjektbank

> **Maskinlesbar Design-Kontrakt:** Dette dokumentet definerer prosjektets låste visuelle identitet og ingeniørregler for Ø.M. Fjelds referanse- og prosjektbank (`prosjektbanken.web.app`). Alle nye sider, komponenter og visninger i dette prosjektet SKAL følge disse spesifikasjonene og bestå `CHK-01`–`CHK-10` i `creative-design-director`.

## 1. Valgt Design-Arketype & Karakter
- **Arketype:** `03. Scandi Architectural / Industrial Engineering Workbench`
- **Domene & Målgruppe:** Daglige ledere, anbudsledere og kalkulatører i Ø.M. Fjeld-konsernet som skal finne, filtrere og eksportere verifiserte prosjektreferanser, byggherreattester og miljøsertifikater under tidspress i tilbudsprosesser.
- **Standard Datatetthet (`data-density`):** `regular (40px kontroller)` med strukturerte nøkkeltall (`tabular-nums`) for m² og MNOK.

## 2. Typografisk Triade & OpenType-Fysikk
- **`--font-display` (Stemme / H1–H2):** `Montserrat` — `line-height: 1.05–1.15`, `letter-spacing: -0.022em`, `text-wrap: balance`.
- **`--font-sans` (UI & Brødtekst):** `Montserrat` / system-ui; `Lato` brukes i genererte offisielle klassiske ØMF PDF-referanseark (`ClassicOmfPDF.tsx`).
- **`--font-mono` (Tall, Koder, Eyebrows):** `ui-monospace, SFMono-Regular, Menlo, monospace` — `font-variant-numeric: tabular-nums slashed-zero`, micro-labels i `11px` uppercase med `+0.06em` tracking.
- **Vekt-Skala:** `400` (brødtekst), `500` (UI-kontroller), `600–700` (overskrifter og primærknapper).

## 3. Fargekjemi (`HEX` & `OKLCH`) og Overflatefysikk
- **Surface 0 (`--color-background`):** `#F4F3EE` / `oklch(0.964 0.008 98.0)` (Varm arkitektonisk sandstein i Light) · `#011627` / `oklch(0.198 0.041 251.2)` (ØMF Dyp Marineblå i Dark)
- **Recessed Well (`--surface-well`):** `#EAE8E0` / `oklch(0.932 0.011 97.5)` (Light) · `#071D30` / `oklch(0.228 0.044 249.8)` (Dark)
- **Surface 1 (`--surface-1` - Kort/Paneler):** `#FFFFFF` / `oklch(1 0 0)` (Light) · `#0B2238` / `oklch(0.258 0.046 249.0)` (Dark ØMF Marine)
- **Surface 2 (`--surface-2` - Hover/Aktiv):** `#F8F7F3` / `oklch(0.978 0.005 98.0)` (Light) · `#12314E` / `oklch(0.305 0.050 248.5)` (Dark)
- **Primary Ink (`--color-foreground`):** `#011627` / `oklch(0.198 0.041 251.2)` (Light) · `#F8FAFC` / `oklch(0.984 0.003 247.9)` (Dark) ($\ge 7.0:1$ AAA kontrast)
- **Secondary Ink (`--color-muted`):** `#475569` / `oklch(0.446 0.030 256.8)` (Light) · `#94A3B8` / `oklch(0.704 0.028 256.8)` (Dark) ($\ge 4.5:1$ AA kontrast)
- **Hairline Border (`--hairline-subtle`):** `rgba(1, 22, 39, 0.09)` (Light) · `rgba(255, 255, 255, 0.10)` (Dark) (`1px solid`)
- **Ø.M. Fjeld Primær- og Sekundærpalett (`lib/omfPalette.ts`):**
  - ØMF Dyp Marine (`--color-omf-dark`): `#011627`
  - ØMF Klassisk Konsernblå (`--color-omf-classic`): `#02547B` (PDF & Bolig/Næring)
  - ØMF Cyan (`--color-omf-cyan`): `#009DE0` (Interaktiv aksent & Bolig)
  - ØMF Lime (`--color-omf-lime`): `#CED600` (Signaturlinje & mørk-modus ikoner)
  - ØMF Petrol / Teal (`--color-omf-teal`): `#0A4660` (Næring & Forretningsbygg, lys-modus ikoner)
  - ØMF Skoggrønn (`--color-omf-green`): `#4D8367` (Helse/Omsorg, Miljøbygg & Byggherreattester)
  - ØMF Gull / Oker (`--color-omf-gold`): `#B49917` (Skole, Utdanning & Barnehage)
  - ØMF Sennep (`--color-omf-mustard`): `#DBBC1F` (Hotell & Fritidsleiligheter)
  - ØMF Teglrød (`--color-omf-red`): `#821D1C` (Beredskapsbygg & Kritisk Sikring)
  - ØMF Varm Betonggrå (`--color-omf-warm-gray`): `#B6B29E` (Industri, Logistikk & Spesialbygg)

## 4. Romlig Arkitektur, Konsentriske Radier & Bevegelse
- **Grid-System:** Asymmetrisk `4/8`-splitt på innlogging og detaljsider; presist kort- og filterrutenett i prosjektoversikten.
- **Konsentrisk Radius-Skala ($R_{\text{outer}} = R_{\text{inner}} + \text{Padding}$):**
  - Badges: `4px` | Kontroller/Input/Knapper: `6px` | Paneler/Dialoger: `10px–12px` | Pills: `9999px`.
- **Bevegelse (Frekvensstyrt):**
  - Tastatur/Fokus: `0ms`
  - Pointer UI: `180ms cubic-bezier(0.23, 1, 0.32, 1)`
  - Knappe-klikk (`:active`): `scale(0.98)` med `90ms` trykk / `180ms` slipp.

## 5. Forbudt i dette prosjektet (Anti-Slop Kontrakt)
- Ingen `indigo-500`/`violet-600` standard-gradienter eller glødende bakgrunns-blobs.
- Ingen generisk «Submit» / «Send inn» – bruk alltid konkrete handlingsverb (*«Åpne prosjektbanken»*, *«Lås opp redigering»*, *«Last ned PDF»*).
- Ingen eksponerte passord eller koder i frontend-kildekoden (`NEXT_PUBLIC_*` eller hardkodede strenger).
