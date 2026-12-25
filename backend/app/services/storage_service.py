from __future__ import annotations

import os
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from fastapi import HTTPException, UploadFile, status

from app.core.config import get_settings

ALLOWED_ACADEMIC_EXTENSIONS: dict[str, dict[str, object]] = {
    ".pdf": {
        "mimes": {"application/pdf"},
        "magic": (b"%PDF-",),
        "default_label": "PDF Document",
        "canonical_mime": "application/pdf",
    },
    ".doc": {
        "mimes": {"application/msword", "application/vnd.ms-word"},
        "magic": (b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1",),
        "default_label": "Word Document",
        "canonical_mime": "application/msword",
    },
    ".docx": {
        "mimes": {
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        },
        "magic": (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08"),
        "default_label": "Word Document",
        "canonical_mime": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    },
    ".ppt": {
        "mimes": {"application/vnd.ms-powerpoint"},
        "magic": (b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1",),
        "default_label": "PowerPoint Presentation",
        "canonical_mime": "application/vnd.ms-powerpoint",
    },
    ".pptx": {
        "mimes": {
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        },
        "magic": (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08"),
        "default_label": "PowerPoint Presentation",
        "canonical_mime": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    },
}


@dataclass(frozen=True)
class ValidatedUpload:
    content: bytes
    original_filename: str
    extension: str
    mime_type: str
    file_size_bytes: int
    file_size_display: str
    default_file_type_label: str


def format_file_size(size_bytes: int) -> str:
    if size_bytes < 1024:
        return f"{size_bytes} B"
    if size_bytes < 1024 * 1024:
        return f"{size_bytes / 1024:.1f} KB"
    return f"{size_bytes / (1024 * 1024):.2f} MB"


def sanitize_display_filename(filename: Optional[str]) -> str:
    base = Path(filename or "document").name
    cleaned = "".join(ch if ch.isalnum() or ch in (" ", ".", "_", "-") else "_" for ch in base).strip()
    return (cleaned or "document")[:255]


async def validate_academic_upload(file: UploadFile) -> ValidatedUpload:
    settings = get_settings()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    safe_name = sanitize_display_filename(file.filename)
    ext = Path(safe_name).suffix.lower()
    spec = ALLOWED_ACADEMIC_EXTENSIONS.get(ext)
    if not spec:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file extension. Allowed formats: PDF (.pdf), Word (.doc, .docx), PowerPoint (.ppt, .pptx).",
        )

    # Read up to max_bytes + 1 to avoid buffering unbounded payloads
    content = await file.read(max_bytes + 1)
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    allowed_mimes: set[str] = spec["mimes"]  # type: ignore[assignment]
    raw_mime = (file.content_type or "").split(";")[0].strip().lower()
    if raw_mime and raw_mime not in allowed_mimes and raw_mime != "application/octet-stream":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid MIME type '{raw_mime}' for {ext} file.",
        )

    magic_prefixes: tuple[bytes, ...] = spec["magic"]  # type: ignore[assignment]
    if not any(content.startswith(prefix) for prefix in magic_prefixes):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File content does not match expected {ext} format signature.",
        )

    canonical_mime: str = spec["canonical_mime"]  # type: ignore[assignment]
    default_label: str = spec["default_label"]  # type: ignore[assignment]

    return ValidatedUpload(
        content=content,
        original_filename=safe_name,
        extension=ext,
        mime_type=canonical_mime,
        file_size_bytes=len(content),
        file_size_display=format_file_size(len(content)),
        default_file_type_label=default_label,
    )


class StorageProvider(ABC):
    """Replaceable file storage provider abstraction."""

    provider_name: str

    @abstractmethod
    def save_file(self, *, content: bytes, extension: str, subdir: str = "") -> str:
        """Persist file bytes and return a provider-scoped storage key."""

    @abstractmethod
    def resolve_local_path(self, *, storage_key: str) -> Path:
        """Return a verified local Path for streaming/downloading."""

    @abstractmethod
    def delete_file(self, *, storage_key: str) -> None:
        """Delete a stored file if it exists; never delete outside storage root."""


class LocalStorageProvider(StorageProvider):
    """Local filesystem storage provider outside public frontend directories."""

    provider_name = "local"

    def __init__(self, root_dir: Path) -> None:
        self.root_dir = root_dir.resolve()

    def _safe_resolve(self, storage_key: str) -> Path:
        if not storage_key or storage_key.startswith("/") or storage_key.startswith("\\"):
            raise ValueError("Invalid storage key.")
        candidate = (self.root_dir / storage_key).resolve()
        if candidate == self.root_dir or not candidate.is_relative_to(self.root_dir):
            raise ValueError("Storage key escapes root directory.")
        return candidate

    def save_file(self, *, content: bytes, extension: str, subdir: str = "") -> str:
        safe_ext = extension if extension.startswith(".") else f".{extension}"
        clean_subdir = "/".join(
            part for part in subdir.replace("\\", "/").split("/") if part and part not in (".", "..")
        )
        filename = f"{uuid.uuid4().hex}{safe_ext.lower()}"
        storage_key = f"{clean_subdir}/{filename}" if clean_subdir else filename
        target_path = self._safe_resolve(storage_key)
        target_path.parent.mkdir(parents=True, exist_ok=True)
        # Write atomically via temp file in same directory
        tmp_path = target_path.with_suffix(f"{target_path.suffix}.tmp")
        try:
            tmp_path.write_bytes(content)
            os.replace(tmp_path, target_path)
        except Exception:
            if tmp_path.exists():
                tmp_path.unlink(missing_ok=True)
            raise
        return storage_key

    def resolve_local_path(self, *, storage_key: str) -> Path:
        path = self._safe_resolve(storage_key)
        if not path.is_file():
            raise FileNotFoundError(f"Stored file not found for key: {storage_key}")
        return path

    def delete_file(self, *, storage_key: str) -> None:
        try:
            path = self._safe_resolve(storage_key)
        except ValueError:
            return
        if path.is_file():
            path.unlink(missing_ok=True)


def get_storage_provider(provider_name: Optional[str] = None) -> StorageProvider:
    settings = get_settings()
    if settings.STORAGE_PROVIDER.lower() == "disabled":
        raise HTTPException(503, "File storage is disabled in this development environment.")
    name = (provider_name or settings.STORAGE_PROVIDER).strip().lower()
    if name == "video_disk":
        return LocalStorageProvider(settings.resolved_local_storage_dir)
    # Historical rows retain their original provider and relative key after migration.
    if name == "supabase" or (name == "local" and settings.STORAGE_PROVIDER.lower() == "supabase"):
        from app.services.supabase_storage import SupabaseStorageProvider

        return SupabaseStorageProvider(settings.SUPABASE_STORAGE_PROJECT, settings.SUPABASE_STORAGE_SECRET_KEY)
    if name == "local":
        return LocalStorageProvider(settings.resolved_local_storage_dir)
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail=f"Unsupported storage provider '{name}'.",
    )
