# Project Setup - Prosjektbank / Referansebank v2

## Filstruktur og mappeorganisering

- `backend/`: Python FastAPI backend (`main.py`, `models.py`, `schemas.py`, `crud.py`, `database.py`).
- `backend/auth.py`: Tilgangskontroll og rollebasert autorisasjon (`viewer` vs. `admin`) med signerte HMAC-SHA256-sesjonstokens. Lesekode og admin-kode leses utelukkende fra miljøvariabler / GCP Secret Manager (`PROSJEKTBANK_ACCESS_CODE` og `PROSJEKTBANK_ADMIN_CODE`).
- `backend/import_all_references.py`: Idempotent masseimport- og kompletteringsskript for ØMFs referansearkiv (dedupliserer prosjekter, henter tekst fra Word/PDF/attester/Excel, harmoniserer kategorier/steder/ØMF-selskaper/entrepriseformer, trekker ut rene RGB-bilder, tagger mot byggekriterier `A–H` og knytter originalfiler/attester/BREEAM-sertifikater til `project_attachments`).
- `backend/cloud_seed_v2.py` og `backend/seed_projects_v2.json`: Versjonert, engangskjørt oppstartsmigrasjon (`app_migrations`) som synkroniserer alle 67 referanseprosjekter, bilder, vedlegg og kategorier til Cloud SQL uten å overskrive fremtidige redigeringer i produksjon.
- `backend/static/`: Opplastede prosjektbilder (`uploaded_images/`) og vedlagte referanseark, byggherreattester og sertifikater (`project_attachments/`).
- `backend/venv/`: Lokalt virtuelt Python-miljø (Python 3.14).
- `frontend/`: Next.js (Turbopack, Tailwind CSS) webapplikasjon.
- `frontend/lib/omfPalette.ts`: Sentralt fargesystem som knytter Ø.M. Fjelds primær- og sekundærpalett (`#011627`, `#02547B`, `#009DE0`, `#CED600`, `#0A4660`, `#4D8367`, `#B49917`, `#DBBC1F`, `#821D1C`, `#B6B29E`) til bygningskategorier og fagkriterier `A–H` med WCAG AA/AAA-verifisert kontrast i både lys og mørk modus.
- `frontend/lib/pdfConfig.ts`: Sentral styring av PDF-malgenerasjon for prosjektreferanser (`Classic` aktiv som standard, `Modern` på vent), norsk tall- og arealformatering (`BRA` / `BTA` / `Kun m²`) samt SSB Byggekostnadsindeks-regulering (Tabell 08651, `2010–2026`) med visningsvalgene `Opprinnelig`, `Indeksreg.` og `Begge deler`.
- `frontend/components/pdf/ClassicOmfPDF.tsx`: Aktiv 1:1 klassisk ØMF-referansemal (`#02547B`, `Lato`, `ØMF / Ø.M. FJELD`-logo).
- `frontend/components/pdf/ModernOmfPDF.tsx`: Ny ØMF-profil (`#011627` marineblå + `#CED600` lime) bevart intakt «på vent» (kan forhåndsvises via demo-bryteren i `PDFPreviewModal.tsx` eller `?previewNewProfile=1`).
- `frontend/context/AuthContext.tsx`, `frontend/components/AppShell.tsx` og `frontend/components/AdminOnlyGuard.tsx`: Tilgangsport ved første besøk, skrivebeskyttet visning som standard (`CV-bank`, `Registrer prosjekt`, `Rediger` og `Slett` skjult for vanlige brukere), opplåsingsdialog for administrator (`<dialog closedby="any">`) og 1-klikks veksling mellom `Admin` og `Leservisning`.
- `DESIGN_IDENTITY.md`: Prosjektets låste visuelle identitet og ingeniørregler.
- `firebase.json`, `.firebaserc` og `firebase_public/`: Firebase Hosting-konfigurasjon for `https://prosjektbanken.web.app` (site `prosjektbanken` i GCP-prosjekt `prosjektbank-v2`), med direkte Cloud Run-rewrites til `prosjektbank-backend` (`/static/**`) og `prosjektbank-frontend` (`**`) i `europe-north1`.
- `docker-compose.yml`: Oppsett for lokal PostgreSQL-database og container-kjøring.

## Database-oppsett

- **Type**: PostgreSQL 15.
- **Lokal database**: Docker container `prosjektbank_db` på port 5432 (`postgresql://user:password@localhost:5432/prosjektbank`).
- **Tilkobling**: `backend/database.py` håndterer tilkobling via standard `DATABASE_URL` lokalt eller Unix socket mot Cloud SQL i skyen.
- **Modeller**: `backend/models.py` definerer SQLAlchemy-modeller.
- **Migrasjoner**: Kjøres automatisk ved oppstart i `backend/main.py:run_migrations()`.

## Eksterne tjenester og APIer

- **Google Firebase Hosting (Primær adresse / SSL / CDN)**:
  - Primær URL: `https://prosjektbanken.web.app` (og `https://prosjektbanken.firebaseapp.com`)
  - Ruter `/static/**` til `prosjektbank-backend` og `**` til `prosjektbank-frontend` i `europe-north1`.
- **Google Cloud Run**: 
  - Frontend: `https://prosjektbank-frontend-rmp63il3jq-lz.a.run.app`
  - Backend API: `https://prosjektbank-backend-rmp63il3jq-lz.a.run.app`
- **Google Cloud SQL**: PostgreSQL-instans `prosjektbank-v2:europe-north1:prosjektbank-db`.
- **Gemini API (primær AI)** og **OpenAI API (reserve)**: Brukes for CV-tolking (`gemini-4-hydrogen`) og ansatt-bio (`gemini-4-neon`) via `backend/utils/ai_client.py` (med `gpt-5.4` som OpenAI-reserve).

## Miljøvariabler og konfigurasjon

- `DATABASE_URL`: Tilkoblingsstreng til PostgreSQL (fallback: `postgresql://user:password@localhost/prosjektbank`).
- `INSTANCE_CONNECTION_NAME`: Cloud SQL-instansnavn ved kjøring i Cloud Run.
- `GEMINI_API_KEY` (eller `GOOGLE_API_KEY`): Primær AI-nøkkel for CV-tolking (`PROSJEKTBANK_CV_MODEL`, standard `gemini-4-hydrogen`) og ansatt-bio (`PROSJEKTBANK_BIO_MODEL`, standard `gemini-4-neon`).
- `OPENAI_API_KEY`: Valgfri reserve-API-nøkkel for OpenAI (`PROSJEKTBANK_OPENAI_MODEL`, standard `gpt-5.4`).
- `PROSJEKTBANK_ACCESS_CODE` / `PROSJEKTBANK_ADMIN_CODE`: Felles lesekode og personlig admin-kode (lagret i `backend/.env` lokalt og i GCP Secret Manager `prosjektbank-access-code` / `prosjektbank-admin-code` i skyen – aldri eksponert i frontend-kode).
- `NEXT_PUBLIC_API_URL`: Backend API URL for frontend (fallback til `http://localhost:8001` lokalt).
- `NEXT_PUBLIC_ENABLE_MODERN_PDF_LAYOUTS`: Sett til `"true"` når organisasjonen offisielt går over til ny ØMF-profil for referanseark (standard: `"false"`).

## Lokale vs. sky-baserte ressurser

- **Lokalt**:
  - PostgreSQL i Docker (`prosjektbank_db`, port 5432).
  - FastAPI backend (`http://localhost:8001`).
  - Next.js frontend (`http://localhost:3001`).
- **Sky**:
  - Google Cloud Platform (prosjekt `prosjektbank-v2`, region `europe-north1`).

## Deployment-prosedyrer og URLs

- **Deploy script (Cloud Run + Firebase Hosting CDN)**: `./deploy.sh` (bygger `linux/amd64` Docker images, pusher til Artifact Registry, oppdaterer Cloud Run-tjenestene med `--update-env-vars` / `--update-secrets` og kjører `firebase deploy --only hosting` slik at Fastly CDN på `prosjektbanken.web.app` serverer nyeste versjon umiddelbart).
- **Cloud Build (`cloudbuild.yaml`)**: Konfigurert med `--update-env-vars` og `--update-secrets` (`DB_PASS`, `PROSJEKTBANK_ACCESS_CODE`, `PROSJEKTBANK_ADMIN_CODE`) for trygg CI/CD mot `europe-north1`.
- **Manuell oppfriskning av Firebase Hosting / CDN**: `npx -y firebase-tools@latest deploy --only hosting --project prosjektbank-v2`.
- **Produksjons-URLs**:
  - Primær adresse (Firebase Hosting): [https://prosjektbanken.web.app](https://prosjektbanken.web.app)
  - Direkte Cloud Run Frontend: [https://prosjektbank-frontend-rmp63il3jq-lz.a.run.app](https://prosjektbank-frontend-rmp63il3jq-lz.a.run.app)
  - Backend API: [https://prosjektbank-backend-rmp63il3jq-lz.a.run.app](https://prosjektbank-backend-rmp63il3jq-lz.a.run.app)
  - API Dokumentasjon (Swagger): [https://prosjektbank-backend-rmp63il3jq-lz.a.run.app/docs](https://prosjektbank-backend-rmp63il3jq-lz.a.run.app/docs)

## Porter og tjenester som kjører lokalt

- **Frontend**: Port `3001` (`http://localhost:3001`) – `npm run dev` i `frontend/`
- **Backend**: Port `8001` (`http://localhost:8001`) – `uvicorn main:app --reload --port 8001` i `backend/`
- **Database**: Port `5432` – Docker container `prosjektbank_db`
