"""Sentral AI-klient for Prosjektbank v2.

Prioriteringsrekkefølge:
1. Gemini API (`GEMINI_API_KEY` eller `GOOGLE_API_KEY`) via `google-genai` Interactions API:
   - CV-tolking (strukturert JSON): `PROSJEKTBANK_CV_MODEL` (standard `gemini-4-hydrogen`)
   - Ansatt-bio (selgende norsk profiltekst): `PROSJEKTBANK_BIO_MODEL` (standard `gemini-4-neon`)
2. OpenAI API (`OPENAI_API_KEY`, fallback hvis Gemini-nøkkel mangler eller feiler):
   - `PROSJEKTBANK_OPENAI_MODEL` (standard `gpt-5.4`, uten `temperature` på `gpt-5*`-modeller)
"""

from __future__ import annotations

import json
import os
import re
from typing import Any, Optional

from dotenv import load_dotenv

load_dotenv()

DEFAULT_GEMINI_CV_MODEL = "gemini-4-hydrogen"
DEFAULT_GEMINI_BIO_MODEL = "gemini-4-neon"
DEFAULT_OPENAI_MODEL = "gpt-5.4"
DEFAULT_MAX_OUTPUT_TOKENS = 32768

_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


def _clean_secret(val: Optional[str]) -> str:
    raw = (val or "").strip()
    if not raw or raw in {"your_api_key_here", "CHANGE_ME"}:
        return ""
    return raw


def get_gemini_api_key() -> str:
    return _clean_secret(os.getenv("GEMINI_API_KEY")) or _clean_secret(os.getenv("GOOGLE_API_KEY"))


def get_openai_api_key() -> str:
    return _clean_secret(os.getenv("OPENAI_API_KEY"))


def has_configured_ai_key() -> bool:
    return bool(get_gemini_api_key() or get_openai_api_key())


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    cleaned = _CODE_FENCE_RE.sub("", (raw_text or "").strip()).strip()
    if not cleaned:
        raise ValueError("Tom JSON-respons fra AI-modell.")
    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if not match:
        raise ValueError("Fant ikke gyldig JSON-objekt i svaret fra AI-modellen.")
    parsed = json.loads(match.group(0))
    if not isinstance(parsed, dict):
        raise ValueError("JSON-responsen var ikke et objekt.")
    return parsed


def _call_gemini_interaction(
    prompt: str,
    *,
    model: str,
    thinking_level: str,
    system_instruction: Optional[str] = None,
) -> str:
    from google import genai

    api_key = get_gemini_api_key()
    if not api_key:
        raise RuntimeError("Gemini API-nøkkel mangler.")
    client = genai.Client(api_key=api_key)
    kwargs: dict[str, Any] = {
        "model": model,
        "input": prompt,
        "generation_config": {
            "thinking_level": thinking_level,
            "max_output_tokens": DEFAULT_MAX_OUTPUT_TOKENS,
        },
    }
    if system_instruction:
        kwargs["system_instruction"] = system_instruction
    interaction = client.interactions.create(**kwargs)
    return (getattr(interaction, "output_text", None) or "").strip()


def _call_openai_chat(
    prompt: str,
    *,
    system_instruction: str,
    json_mode: bool = False,
) -> str:
    from openai import OpenAI

    api_key = get_openai_api_key()
    if not api_key:
        raise RuntimeError("OpenAI API-nøkkel mangler.")
    model = (os.getenv("PROSJEKTBANK_OPENAI_MODEL") or DEFAULT_OPENAI_MODEL).strip()
    client = OpenAI(api_key=api_key)
    req: dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_instruction},
            {"role": "user", "content": prompt},
        ],
    }
    if json_mode:
        req["response_format"] = {"type": "json_object"}
    # gpt-5*-modeller støtter ikke egendefinert temperature — behold kun for eldre modeller
    if not model.lower().startswith("gpt-5"):
        req["temperature"] = 0.2 if json_mode else 0.7
    response = client.chat.completions.create(**req)
    return (response.choices[0].message.content or "").strip()


def _format_ai_error(exc: Exception, *, gemini_configured: bool = False) -> str:
    msg = str(exc)
    low = msg.lower()
    if "insufficient_quota" in low or "no credits remaining" in low:
        if gemini_configured:
            return "OpenAI-kvoten er tom."
        return "AI-kvoten på konfigurert OpenAI-nøkkel er tom. Fyll på kreditt eller legg inn GEMINI_API_KEY."
    return msg


def parse_cv_structured(prompt: str) -> dict[str, Any]:
    """Parser CV-tekst til strukturert JSON via Gemini 4 Hydrogen (primær) eller OpenAI gpt-5.4 (reserve)."""
    sys_prompt = "Du er en assistent som kun svarer med ett gyldig JSON-objekt uten markdown-kodeblokker."
    cv_model = (os.getenv("PROSJEKTBANK_CV_MODEL") or DEFAULT_GEMINI_CV_MODEL).strip()
    has_gemini = bool(get_gemini_api_key())
    errors: list[str] = []

    if has_gemini:
        try:
            raw = _call_gemini_interaction(
                prompt,
                model=cv_model,
                thinking_level="low",
                system_instruction=sys_prompt,
            )
            return _extract_json_object(raw)
        except Exception as exc:
            err_txt = _format_ai_error(exc, gemini_configured=True)
            print(f"[ai_client] Gemini CV-tolking ({cv_model}) feilet: {err_txt}")
            errors.append(f"Gemini ({cv_model}): {err_txt}")

    if get_openai_api_key():
        try:
            raw = _call_openai_chat(
                prompt,
                system_instruction=sys_prompt,
                json_mode=True,
            )
            return _extract_json_object(raw)
        except Exception as exc:
            err_txt = _format_ai_error(exc, gemini_configured=has_gemini)
            print(f"[ai_client] OpenAI CV-reserve feilet: {err_txt}")
            errors.append(f"OpenAI: {err_txt}")

    if errors:
        return {"error": f"AI parsing failed: {' | '.join(errors)}"}
    return {"error": "Ingen AI-nøkkel konfigurert (sett GEMINI_API_KEY eller OPENAI_API_KEY)."}


def generate_bio_text(prompt: str) -> str:
    """Genererer norsk CV-profiltekst via Gemini 4 Neon (primær) eller OpenAI gpt-5.4 (reserve)."""
    sys_prompt = "Du er en ekspert på å skrive CV-profiler for bygg- og anleggsbransjen på norsk."
    bio_model = (os.getenv("PROSJEKTBANK_BIO_MODEL") or DEFAULT_GEMINI_BIO_MODEL).strip()
    has_gemini = bool(get_gemini_api_key())
    errors: list[str] = []

    if has_gemini:
        try:
            return _call_gemini_interaction(
                prompt,
                model=bio_model,
                thinking_level="medium",
                system_instruction=sys_prompt,
            )
        except Exception as exc:
            err_txt = _format_ai_error(exc, gemini_configured=True)
            print(f"[ai_client] Gemini bio-generering ({bio_model}) feilet: {err_txt}")
            errors.append(f"Gemini ({bio_model}): {err_txt}")

    if get_openai_api_key():
        try:
            return _call_openai_chat(
                prompt,
                system_instruction=sys_prompt,
                json_mode=False,
            )
        except Exception as exc:
            err_txt = _format_ai_error(exc, gemini_configured=has_gemini)
            print(f"[ai_client] OpenAI bio-reserve feilet: {err_txt}")
            errors.append(f"OpenAI: {err_txt}")

    if errors:
        raise RuntimeError(" | ".join(errors))
    raise RuntimeError("Ingen AI-nøkkel konfigurert (sett GEMINI_API_KEY eller OPENAI_API_KEY).")
