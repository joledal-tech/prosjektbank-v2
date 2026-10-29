import datetime
import json
import os
import re
from sqlalchemy import text
from sqlalchemy.orm import Session
import models

MIGRATION_ID = "seed_omf_67_references_v2_2026_10_28"
SEED_FILE = os.path.join(os.path.dirname(__file__), "seed_projects_v2.json")


def _norm_key(s: str) -> str:
    return re.sub(r"[^a-z0-9æøå]+", "", (s or "").lower())


def run_seed_v2_once(db: Session) -> None:
    if not os.path.exists(SEED_FILE):
        return

    db.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS app_migrations (
                migration_id VARCHAR PRIMARY KEY,
                applied_at VARCHAR NOT NULL
            )
            """
        )
    )
    db.commit()

    already = db.execute(
        text("SELECT 1 FROM app_migrations WHERE migration_id = :mid"),
        {"mid": MIGRATION_ID},
    ).fetchone()
    if already:
        return

    with open(SEED_FILE, "r", encoding="utf-8") as f:
        records = json.load(f)

    tags_by_name = {t.name: t for t in db.query(models.Tag).all()}
    existing_by_norm = {
        _norm_key(p.name): p for p in db.query(models.Project).all()
    }

    scalar_fields = [
        "name",
        "description",
        "type",
        "location",
        "time_frame",
        "relevance",
        "relevance_role",
        "challenges",
        "contract_type",
        "performed_by",
        "area_m2",
        "area_unit",
        "contract_value_mnok",
        "certification",
        "contact_person",
        "contact_email",
        "contact_phone",
        "client",
        "role_description",
        "image_url",
        "tags",
    ]

    active_types = set()
    updated_count = 0
    created_count = 0

    for rec in records:
        nk = _norm_key(rec["name"])
        proj = existing_by_norm.get(nk)
        if proj is None:
            proj = models.Project(name=rec["name"], type=rec["type"], location=rec["location"])
            db.add(proj)
            db.flush()
            existing_by_norm[nk] = proj
            created_count += 1
        else:
            updated_count += 1

        for field in scalar_fields:
            setattr(proj, field, rec.get(field))

        active_types.add(rec["type"])

        # Sync structured tags by canonical Tag.name
        wanted_tags = [
            tags_by_name[tname]
            for tname in (rec.get("structured_tag_names") or [])
            if tname in tags_by_name
        ]
        proj.structured_tags = wanted_tags

        # Sync images cleanly to match packaged /static/uploaded_images/
        db.query(models.ProjectImage).filter(models.ProjectImage.project_id == proj.id).delete()
        for img_url in rec.get("images") or []:
            db.add(models.ProjectImage(url=img_url, project_id=proj.id))

        # Sync attachments (preserve any existing rows whose file_path already matches, add missing)
        existing_att_paths = {
            a.file_path
            for a in db.query(models.ProjectAttachment)
            .filter(models.ProjectAttachment.project_id == proj.id)
            .all()
        }
        for att in rec.get("attachments") or []:
            if att["file_path"] not in existing_att_paths:
                db.add(
                    models.ProjectAttachment(
                        project_id=proj.id,
                        filename=att["filename"],
                        file_path=att["file_path"],
                        file_type=att.get("file_type") or "file",
                        upload_date=att.get("upload_date") or datetime.datetime.now().isoformat(),
                    )
                )
                existing_att_paths.add(att["file_path"])

    db.flush()

    # Sync ProjectType table to canonical active types only
    seen_types = set()
    for pt in db.query(models.ProjectType).all():
        if pt.name not in active_types or pt.name in seen_types:
            db.delete(pt)
        else:
            seen_types.add(pt.name)
    for t_name in sorted(active_types):
        if t_name not in seen_types:
            db.add(models.ProjectType(name=t_name))

    db.execute(
        text("INSERT INTO app_migrations (migration_id, applied_at) VALUES (:mid, :ts)"),
        {"mid": MIGRATION_ID, "ts": datetime.datetime.now().isoformat()},
    )
    db.commit()
    print(
        f"Applied {MIGRATION_ID}: created={created_count}, updated={updated_count}, total={len(records)}"
    )
