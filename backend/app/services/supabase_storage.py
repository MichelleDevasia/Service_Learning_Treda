"""Private Supabase objects, served only via TREDA's authorised download routes."""
import mimetypes
import os
import re
import tempfile
import uuid
from functools import lru_cache
from pathlib import Path

import httpx
from fastapi import HTTPException

from app.services.storage_service import StorageProvider


@lru_cache(maxsize=1)
def _cache():
    # FileResponse and PDF rendering need a filesystem path after the handler returns.
    return tempfile.TemporaryDirectory(prefix="treda-storage-", ignore_cleanup_errors=True)


class SupabaseStorageProvider(StorageProvider):
    provider_name = "supabase"

    def __init__(self, project: str, secret: str):
        if not re.fullmatch(r"[a-z0-9]{20}", project) or not secret:
            raise HTTPException(503, "Private file storage is not configured.")
        self.base = f"https://{project}.supabase.co/storage/v1/object/treda-private"
        self.headers = {"apikey": secret}

    @staticmethod
    def _key(key: str) -> str:
        if not re.fullmatch(r"[A-Za-z0-9_./-]+", key) or any(
            part in {"", ".", ".."} for part in key.split("/")
        ):
            raise ValueError("Invalid storage key.")
        return key

    def _request(self, method: str, key: str, content: bytes | None = None) -> bytes:
        headers = self.headers.copy()
        if content is not None:
            headers["Content-Type"] = mimetypes.guess_type(key)[0] or "application/octet-stream"
            headers["x-upsert"] = "false"
        try:
            result = httpx.request(
                method, f"{self.base}/{self._key(key)}", headers=headers,
                content=content, timeout=120, trust_env=False,
            )
        except httpx.HTTPError:
            raise HTTPException(503, "Private file storage is unavailable.") from None
        if result.status_code == 400 and method in {"GET", "DELETE"}:
            try:
                error = result.json()
            except ValueError:
                error = {}
            if isinstance(error, dict) and (str(error.get("statusCode")) == "404" or error.get("error") == "not_found"):
                raise FileNotFoundError("Stored file not found.")
        if result.status_code == 404:
            raise FileNotFoundError("Stored file not found.")
        if result.status_code == 413:
            raise HTTPException(413, "File exceeds the storage upload limit.")
        if not result.is_success:
            raise HTTPException(502, "Private file storage request failed.")
        return result.content

    def save_file(self, *, content: bytes, extension: str, subdir: str = "") -> str:
        suffix = extension.lstrip(".").lower()
        if not re.fullmatch("[a-z0-9]+", suffix):
            raise ValueError("Invalid extension.")
        key = self._key("/".join(filter(None, (subdir.strip("/"), f"{uuid.uuid4().hex}.{suffix}"))))
        self._request("POST", key, content)
        return key

    def _path(self, key: str) -> Path:
        return Path(_cache().name) / self._key(key)

    def resolve_local_path(self, *, storage_key: str) -> Path:
        # TREDA generates a fresh UUID on replacement. Existing keys are immutable.
        target = self._path(storage_key)
        if not target.is_file():
            data = self._request("GET", storage_key)
            target.parent.mkdir(parents=True, exist_ok=True)
            tmp = target.with_name(uuid.uuid4().hex + ".tmp")
            try:
                tmp.write_bytes(data)
                os.replace(tmp, target)
            finally:
                tmp.unlink(missing_ok=True)
        return target

    def delete_file(self, *, storage_key: str) -> None:
        try:
            self._request("DELETE", storage_key)
        except FileNotFoundError:
            pass
        self._path(storage_key).unlink(missing_ok=True)
