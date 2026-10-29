import base64
import hashlib
import hmac
import json
import os
import time
from typing import Literal, Optional

from fastapi import Depends, Header, HTTPException
from pydantic import BaseModel

RoleType = Literal["viewer", "admin"]
TOKEN_TTL_SECONDS = 90 * 24 * 60 * 60  # 90 days


class LoginRequest(BaseModel):
    code: str


class AuthStatusResponse(BaseModel):
    authenticated: bool
    role: RoleType
    token: Optional[str] = None


def _get_codes() -> tuple[str, str]:
    access_code = (os.getenv("PROSJEKTBANK_ACCESS_CODE") or "").strip()
    admin_code = (os.getenv("PROSJEKTBANK_ADMIN_CODE") or "").strip()
    if not access_code or not admin_code:
        raise HTTPException(
            status_code=503,
            detail="Tilgangskontroll er ikke konfigurert på serveren.",
        )
    return access_code, admin_code


def _get_signing_secret(access_code: str, admin_code: str) -> bytes:
    explicit = (os.getenv("PROSJEKTBANK_AUTH_SECRET") or "").strip()
    if explicit:
        return explicit.encode("utf-8")
    seed = f"omf-prosjektbank-v2|{admin_code}|{access_code}|{os.getenv('DB_PASS', 'local-dev')}"
    return hashlib.sha256(seed.encode("utf-8")).digest()


def _code_fingerprint(code: str) -> str:
    return hashlib.sha256(code.encode("utf-8")).hexdigest()[:12]


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode((data + padding).encode("ascii"))


def create_session_token(role: RoleType) -> str:
    access_code, admin_code = _get_codes()
    active_code = admin_code if role == "admin" else access_code
    payload = {
        "role": role,
        "exp": int(time.time()) + TOKEN_TTL_SECONDS,
        "fp": _code_fingerprint(active_code),
    }
    payload_b64 = _b64url_encode(
        json.dumps(payload, separators=(",", ":")).encode("utf-8")
    )
    secret = _get_signing_secret(access_code, admin_code)
    sig = hmac.new(secret, payload_b64.encode("ascii"), hashlib.sha256).digest()
    sig_b64 = _b64url_encode(sig)
    return f"{payload_b64}.{sig_b64}"


def verify_code_and_issue_token(submitted_code: str) -> tuple[RoleType, str]:
    access_code, admin_code = _get_codes()
    candidate = (submitted_code or "").strip()
    if not candidate:
        raise HTTPException(status_code=401, detail="Skriv inn tilgangskode.")

    if hmac.compare_digest(candidate.encode("utf-8"), admin_code.encode("utf-8")):
        return "admin", create_session_token("admin")

    if hmac.compare_digest(candidate.encode("utf-8"), access_code.encode("utf-8")):
        return "viewer", create_session_token("viewer")

    raise HTTPException(
        status_code=401,
        detail="Ugyldig tilgangskode. Kontroller koden og prøv igjen.",
    )


def verify_session_token(token: str) -> RoleType:
    access_code, admin_code = _get_codes()
    if not token or "." not in token:
        raise HTTPException(status_code=401, detail="Innlogging kreves.")

    parts = token.split(".")
    if len(parts) != 2:
        raise HTTPException(status_code=401, detail="Ugyldig sesjon.")

    payload_b64, sig_b64 = parts
    secret = _get_signing_secret(access_code, admin_code)
    expected_sig = _b64url_encode(
        hmac.new(secret, payload_b64.encode("ascii"), hashlib.sha256).digest()
    )
    if not hmac.compare_digest(sig_b64, expected_sig):
        raise HTTPException(status_code=401, detail="Sesjonen er utløpt. Logg inn på nytt.")

    try:
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=401, detail="Ugyldig sesjonsdata.")

    role = payload.get("role")
    exp = payload.get("exp", 0)
    fp = payload.get("fp", "")

    if role not in ("viewer", "admin"):
        raise HTTPException(status_code=401, detail="Ugyldig tilgangsnivå.")

    if not isinstance(exp, int) or exp < int(time.time()):
        raise HTTPException(status_code=401, detail="Sesjonen er utløpt. Logg inn på nytt.")

    expected_fp = _code_fingerprint(admin_code if role == "admin" else access_code)
    if not hmac.compare_digest(str(fp), expected_fp):
        raise HTTPException(status_code=401, detail="Tilgangskoden er oppdatert. Logg inn på nytt.")

    return role


def _extract_bearer_token(authorization: Optional[str]) -> str:
    if not authorization:
        raise HTTPException(status_code=401, detail="Tilgangskode kreves.")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(status_code=401, detail="Ugyldig autorisasjonsheader.")
    return token.strip()


def require_viewer(authorization: Optional[str] = Header(default=None)) -> RoleType:
    token = _extract_bearer_token(authorization)
    return verify_session_token(token)


def require_admin(authorization: Optional[str] = Header(default=None)) -> RoleType:
    role = require_viewer(authorization)
    if role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Skrivebeskyttet modus: Kun administrator kan legge til, redigere eller slette innhold.",
        )
    return role
