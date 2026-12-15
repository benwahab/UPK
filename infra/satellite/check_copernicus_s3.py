#!/usr/bin/env python3
"""Preflight authenticated Copernicus S3 access and byte-range support.

Only a small prefix range is read for one STAC scene. No full product is
downloaded, and credentials are read exclusively from environment variables.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

ENDPOINT = "https://eodata.dataspace.copernicus.eu"
BUCKET = "eodata"
RANGE_BYTES = 16 * 1024
ASSET_NAMES = ("blue", "green", "red", "scl")


class PreflightError(RuntimeError):
    pass


def s3_key(href: str) -> str:
    parsed = urlparse(href)
    if parsed.scheme != "s3" or parsed.netloc != BUCKET:
        raise PreflightError("Actif non S3 Copernicus ou bucket inattendu.")
    key = parsed.path.lstrip("/")
    if not key.startswith("Sentinel-2/") or ".." in key.split("/"):
        raise PreflightError("Clé S3 hors du préfixe Sentinel-2 autorisé.")
    return key


def check_asset(client: Any, key: str) -> dict[str, Any]:
    try:
        head = client.head_object(Bucket=BUCKET, Key=key)
        size = int(head.get("ContentLength", 0))
        if size <= RANGE_BYTES:
            raise PreflightError(f"Objet trop petit ou vide pour un contrôle de plage : {key}")
        response = client.get_object(
            Bucket=BUCKET, Key=key, Range=f"bytes=0-{RANGE_BYTES - 1}"
        )
    except PreflightError:
        raise
    except Exception as error:
        raise PreflightError(
            "Accès Copernicus S3 refusé ou actif indisponible (vérifier les clés et permissions)."
        ) from error
    try:
        status = response.get("ResponseMetadata", {}).get("HTTPStatusCode")
        content_range = response.get("ContentRange", "")
        if status != 206 or not content_range.startswith(f"bytes 0-{RANGE_BYTES - 1}/"):
            raise PreflightError(
                f"Le serveur ne respecte pas la lecture partielle HTTP 206 pour {key}."
            )
        payload = response["Body"].read(RANGE_BYTES + 1)
        if len(payload) != RANGE_BYTES:
            raise PreflightError(f"Plage reçue incomplète pour {key}.")
    finally:
        response.get("Body") and response["Body"].close()
    return {"key": key, "size_bytes": size, "range_bytes_verified": len(payload), "http_status": status}


def run_preflight(manifest_path: Path, access_key: str, secret_key: str) -> dict[str, Any]:
    if not access_key or not secret_key:
        raise PreflightError("Secrets S3 Copernicus absents : configurez les deux secrets GitHub.")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    scenes = manifest.get("scenes")
    if not isinstance(scenes, list) or not scenes:
        raise PreflightError("Le manifeste STAC ne contient aucune scène.")
    selected = next((scene for scene in scenes if all(
        isinstance((scene.get("assets") or {}).get(name), str)
        and (scene["assets"][name].startswith("s3://"))
        for name in ASSET_NAMES
    )), None)
    if selected is None:
        raise PreflightError("Aucune scène ne contient les quatre actifs S3 requis.")
    import boto3

    client = boto3.client(
        "s3", endpoint_url=ENDPOINT, region_name="default",
        aws_access_key_id=access_key, aws_secret_access_key=secret_key,
    )
    checks = []
    for name in ASSET_NAMES:
        checks.append({"asset": name, **check_asset(client, s3_key(selected["assets"][name]))})
    return {
        "schema_version": 1,
        "source": "Copernicus Data Space Ecosystem S3",
        "endpoint": ENDPOINT,
        "bucket": BUCKET,
        "scene_id": selected.get("id"),
        "scene_datetime": selected.get("datetime"),
        "checks": checks,
        "result": "authenticated_range_reads_verified",
        "notice": "Only the first 16 KiB of each selected asset was read; no full product was downloaded.",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--report", type=Path, default=Path("copernicus-s3-preflight.json"))
    args = parser.parse_args()
    try:
        report = run_preflight(
            args.manifest,
            os.environ.get("COPERNICUS_S3_ACCESS_KEY", ""),
            os.environ.get("COPERNICUS_S3_SECRET_KEY", ""),
        )
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\\n", encoding="utf-8")
        print("Accès S3 Copernicus et lectures partielles vérifiés pour une scène.")
        return 0
    except (PreflightError, OSError, ValueError, KeyError) as error:
        print(f"Échec du précontrôle S3 Copernicus : {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
