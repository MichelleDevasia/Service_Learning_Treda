from __future__ import annotations

import math
import subprocess
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from fastapi import HTTPException, UploadFile, status

from app.core.config import get_settings
from app.services.storage_service import format_file_size, get_storage_provider, sanitize_display_filename

ALLOWED_VIDEO_EXTENSIONS: dict[str, dict[str, object]] = {
    ".mp4": {
        "mimes": {"video/mp4"},
        "canonical_mime": "video/mp4",
    },
    ".webm": {
        "mimes": {"video/webm"},
        "canonical_mime": "video/webm",
    },
    ".ogg": {
        "mimes": {"video/ogg", "application/ogg"},
        "canonical_mime": "video/ogg",
    },
}


def video_storage(key: str):
    # Only new uploads are pinned to disk. Older keys may have migrated to Supabase.
    return get_storage_provider("video_disk" if key.startswith("video_disk/") else None)


def probe_local_video_duration(storage_key: str) -> Optional[int]:
    """Return the playable duration of a stored local video, in whole seconds."""
    formats = {".mp4": "mov", ".webm": "matroska", ".ogg": "ogg"}
    try:
        path = video_storage(storage_key).resolve_local_path(storage_key=storage_key)
        container = formats.get(path.suffix.lower())
        if not container:
            return None
        result = subprocess.run(
            ["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-f", container,
             "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
            capture_output=True, text=True, check=True, timeout=10,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        seconds = float(result.stdout.strip())
    except (OSError, subprocess.SubprocessError, ValueError):
        return None
    if math.isfinite(seconds) and 0 < seconds < 2**31 - 1:
        return math.ceil(seconds)
    return None


@dataclass(frozen=True)
class ValidatedVideoUpload:
    content: bytes
    original_filename: str
    extension: str
    mime_type: str
    file_size_bytes: int
    file_size_display: str


@dataclass(frozen=True)
class VideoUploadResult:
    provider: str
    provider_video_id: Optional[str]
    storage_key: Optional[str]
    mime_type: str
    file_size_bytes: int
    upload_status: str
    processing_status: str


@dataclass(frozen=True)
class VideoPlaybackInfo:
    provider: str
    playback_url: Optional[str]
    mime_type: Optional[str]
    duration_seconds: Optional[int]
    upload_status: str
    processing_status: str
    is_active: bool


def _matches_video_magic(ext: str, content: bytes) -> bool:
    if ext == ".mp4":
        # ISO BMFF ftyp box typically at offset 4
        return len(content) >= 12 and content[4:8] == b"ftyp"
    if ext == ".webm":
        return content.startswith(b"\x1a\x45\xdf\xa3")
    if ext == ".ogg":
        return content.startswith(b"OggS")
    return False


async def validate_video_upload(file: UploadFile) -> ValidatedVideoUpload:
    settings = get_settings()
    max_bytes = settings.MAX_VIDEO_UPLOAD_SIZE_MB * 1024 * 1024

    safe_name = sanitize_display_filename(file.filename)
    ext = Path(safe_name).suffix.lower()
    spec = ALLOWED_VIDEO_EXTENSIONS.get(ext)
    if not spec:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported video format. Allowed formats: MP4 (.mp4), WebM (.webm), Ogg (.ogg).",
        )

    content = await file.read(max_bytes + 1)
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded video file is empty.",
        )
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Video exceeds maximum allowed size of {settings.MAX_VIDEO_UPLOAD_SIZE_MB} MB.",
        )

    allowed_mimes: set[str] = spec["mimes"]  # type: ignore[assignment]
    raw_mime = (file.content_type or "").split(";")[0].strip().lower()
    if raw_mime and raw_mime not in allowed_mimes and raw_mime != "application/octet-stream":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid MIME type '{raw_mime}' for {ext} video.",
        )

    if not _matches_video_magic(ext, content):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File content does not match expected {ext} video signature.",
        )

    canonical_mime: str = spec["canonical_mime"]  # type: ignore[assignment]
    return ValidatedVideoUpload(
        content=content,
        original_filename=safe_name,
        extension=ext,
        mime_type=canonical_mime,
        file_size_bytes=len(content),
        file_size_display=format_file_size(len(content)),
    )


class VideoProvider(ABC):
    """Common provider interface so course lessons do not depend on one video host."""

    provider_name: str

    @abstractmethod
    def upload_video(
        self, *, lesson_id: uuid.UUID, uploaded: ValidatedVideoUpload
    ) -> VideoUploadResult:
        """Store or upload a video and return provider metadata."""

    @abstractmethod
    def replace_video(
        self,
        *,
        lesson_id: uuid.UUID,
        uploaded: ValidatedVideoUpload,
        previous_storage_key: Optional[str] = None,
        previous_provider_video_id: Optional[str] = None,
    ) -> VideoUploadResult:
        """Replace an existing video asset safely."""

    @abstractmethod
    def delete_or_deactivate(
        self,
        *,
        storage_key: Optional[str] = None,
        provider_video_id: Optional[str] = None,
    ) -> None:
        """Delete or deactivate the provider's video asset."""

    @abstractmethod
    def get_playback_info(
        self,
        *,
        course_id: uuid.UUID,
        lesson_id: uuid.UUID,
        storage_key: Optional[str],
        provider_video_id: Optional[str],
        mime_type: Optional[str],
        duration_seconds: Optional[int],
        upload_status: str,
        processing_status: str,
        is_active: bool,
    ) -> VideoPlaybackInfo:
        """Return authorised playback metadata (never exposing privileged API keys)."""

    @abstractmethod
    def get_processing_status(
        self, *, storage_key: Optional[str], provider_video_id: Optional[str]
    ) -> str:
        """Return current processing status."""


class LocalVideoProvider(VideoProvider):
    """Local filesystem video provider backed by the configured StorageProvider."""

    provider_name = "local"

    def upload_video(
        self, *, lesson_id: uuid.UUID, uploaded: ValidatedVideoUpload
    ) -> VideoUploadResult:
        storage = get_storage_provider("video_disk")
        storage_key = storage.save_file(
            content=uploaded.content,
            extension=uploaded.extension,
            subdir=f"video_disk/{lesson_id}",
        )
        return VideoUploadResult(
            provider="local",
            provider_video_id=None,
            storage_key=storage_key,
            mime_type=uploaded.mime_type,
            file_size_bytes=uploaded.file_size_bytes,
            upload_status="uploaded",
            processing_status="ready",
        )

    def replace_video(
        self,
        *,
        lesson_id: uuid.UUID,
        uploaded: ValidatedVideoUpload,
        previous_storage_key: Optional[str] = None,
        previous_provider_video_id: Optional[str] = None,
    ) -> VideoUploadResult:
        res = self.upload_video(lesson_id=lesson_id, uploaded=uploaded)
        if previous_storage_key:
            video_storage(previous_storage_key).delete_file(storage_key=previous_storage_key)
        return res

    def delete_or_deactivate(
        self,
        *,
        storage_key: Optional[str] = None,
        provider_video_id: Optional[str] = None,
    ) -> None:
        if storage_key:
            video_storage(storage_key).delete_file(storage_key=storage_key)

    def get_playback_info(
        self,
        *,
        course_id: uuid.UUID,
        lesson_id: uuid.UUID,
        storage_key: Optional[str],
        provider_video_id: Optional[str],
        mime_type: Optional[str],
        duration_seconds: Optional[int],
        upload_status: str,
        processing_status: str,
        is_active: bool,
    ) -> VideoPlaybackInfo:
        playback_url = (
            f"/api/v1/courses/{course_id}/lessons/{lesson_id}/video/stream"
            if is_active and storage_key
            else None
        )
        return VideoPlaybackInfo(
            provider="local",
            playback_url=playback_url,
            mime_type=mime_type,
            duration_seconds=duration_seconds,
            upload_status=upload_status,
            processing_status=processing_status,
            is_active=is_active,
        )

    def get_processing_status(
        self, *, storage_key: Optional[str], provider_video_id: Optional[str]
    ) -> str:
        if not storage_key:
            return "unconfigured"
        try:
            video_storage(storage_key).resolve_local_path(storage_key=storage_key)
            return "ready"
        except (FileNotFoundError, ValueError):
            return "failed"


class BunnyStreamVideoProvider(VideoProvider):
    """Bunny Stream boundary (disabled by default until real credentials are configured)."""

    provider_name = "bunny"

    def _require_configured(self) -> None:
        settings = get_settings()
        if (
            not settings.BUNNY_STREAM_ENABLED
            or not settings.BUNNY_STREAM_LIBRARY_ID.strip()
            or not settings.BUNNY_STREAM_API_KEY.strip()
        ):
            raise HTTPException(
                status_code=status.HTTP_501_NOT_IMPLEMENTED,
                detail=(
                    "Bunny Stream is not configured or enabled in this environment. "
                    "Use the local video provider for development."
                ),
            )

    def upload_video(
        self, *, lesson_id: uuid.UUID, uploaded: ValidatedVideoUpload
    ) -> VideoUploadResult:
        self._require_configured()
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Bunny Stream live upload requires active Bunny Stream API integration.",
        )

    def replace_video(
        self,
        *,
        lesson_id: uuid.UUID,
        uploaded: ValidatedVideoUpload,
        previous_storage_key: Optional[str] = None,
        previous_provider_video_id: Optional[str] = None,
    ) -> VideoUploadResult:
        self._require_configured()
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Bunny Stream live replace requires active Bunny Stream API integration.",
        )

    def delete_or_deactivate(
        self,
        *,
        storage_key: Optional[str] = None,
        provider_video_id: Optional[str] = None,
    ) -> None:
        self._require_configured()

    def get_playback_info(
        self,
        *,
        course_id: uuid.UUID,
        lesson_id: uuid.UUID,
        storage_key: Optional[str],
        provider_video_id: Optional[str],
        mime_type: Optional[str],
        duration_seconds: Optional[int],
        upload_status: str,
        processing_status: str,
        is_active: bool,
    ) -> VideoPlaybackInfo:
        settings = get_settings()
        if not settings.BUNNY_STREAM_ENABLED or not settings.BUNNY_STREAM_CDN_HOSTNAME.strip():
            return VideoPlaybackInfo(
                provider="bunny",
                playback_url=None,
                mime_type=None,
                duration_seconds=duration_seconds,
                upload_status=upload_status,
                processing_status="unconfigured",
                is_active=False,
            )
        url = (
            f"https://{settings.BUNNY_STREAM_CDN_HOSTNAME.strip()}/{provider_video_id}/playlist.m3u8"
            if is_active and provider_video_id
            else None
        )
        return VideoPlaybackInfo(
            provider="bunny",
            playback_url=url,
            mime_type="application/x-mpegURL",
            duration_seconds=duration_seconds,
            upload_status=upload_status,
            processing_status=processing_status,
            is_active=is_active,
        )

    def get_processing_status(
        self, *, storage_key: Optional[str], provider_video_id: Optional[str]
    ) -> str:
        settings = get_settings()
        if not settings.BUNNY_STREAM_ENABLED:
            return "unconfigured"
        return "processing" if provider_video_id else "unconfigured"


def get_video_provider(provider_name: Optional[str] = None) -> VideoProvider:
    settings = get_settings()
    name = (provider_name or settings.VIDEO_PROVIDER).strip().lower()
    if name == "local":
        return LocalVideoProvider()
    if name == "bunny":
        return BunnyStreamVideoProvider()
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail=f"Unsupported video provider '{name}'.",
    )
