from __future__ import annotations

import io
from collections import Counter
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal, Optional

from fastapi import HTTPException, UploadFile, status

from app.core.config import get_settings
from pypdf import PdfReader

ValidationStatus = Literal["valid", "needs_correction", "duplicate", "malformed"]

QUESTION_HEADER_RE = re.compile(
    r"^\s*(?:Question\s+(\d+)\s*[:.\-)]|Q\s*(\d+)\s*[:.\-)]|(\d+)\s*[.)])\s*(.+)$",
    re.IGNORECASE,
)
OPTION_RE = re.compile(r"^\s*(?:\(([A-Za-z])\)|([A-Za-z])[.)])\s+(.+)$")
ANSWER_RE = re.compile(
    r"^\s*(?:Correct\s+Answer|Answer|Ans)\s*[:\-]\s*(.+)$",
    re.IGNORECASE,
)
EXPLANATION_RE = re.compile(r"^\s*(?:Explanation|Rationale)\s*[:\-]\s*(.+)$", re.IGNORECASE)


@dataclass
class ExtractedQuestionItem:
    number: int
    question_text: str
    options: list[str]
    option_labels: list[str]
    correct_option_index: Optional[int]
    explanation: Optional[str]
    validation_status: ValidationStatus
    validation_note: Optional[str] = None
    is_approved: bool = True


@dataclass
class ExtractionResult:
    raw_text_length: int
    total_detected: int
    valid_count: int
    needs_correction_count: int
    duplicate_count: int
    failed_count: int
    questions: list[ExtractedQuestionItem] = field(default_factory=list)


async def read_question_bank_document(file: UploadFile) -> tuple[str, bytes]:
    extension = Path(file.filename or "").suffix.lower()
    if extension not in {".pdf", ".txt"}:
        raise HTTPException(400, "Unsupported question bank file format. Allowed formats: .pdf, .txt")
    limit_mb = get_settings().MAX_UPLOAD_SIZE_MB
    limit_bytes = limit_mb * 1024 * 1024
    content = await file.read(limit_bytes + 1)
    if not content or len(content) > limit_bytes:
        raise HTTPException(400, f"File must be non-empty and under {limit_mb} MB.")
    return extension, content


def extract_text_from_document(*, content: bytes, extension: str) -> str:
    """Extract raw text from a .pdf or .txt document."""
    ext = extension.lower()
    if ext == ".txt":
        for encoding in ("utf-8-sig", "utf-8", "latin-1"):
            try:
                text = content.decode(encoding)
                break
            except UnicodeDecodeError:
                continue
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unable to decode text document as UTF-8 or Latin-1.",
            )
        if len(text.strip()) < 10:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded text document is empty or contains insufficient content.",
            )
        return text

    if ext == ".pdf":
        try:
            reader = PdfReader(io.BytesIO(content))
            if reader.is_encrypted:
                raise HTTPException(400, "Upload a PDF without password protection.")
            pages_text = [(page.extract_text() or "") for page in reader.pages]
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or corrupted PDF file.",
            ) from exc

        if not pages_text:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded PDF has no pages.",
            )

        # Remove repeated numbered running headers before joining option continuations.
        if len(pages_text) > 1:
            headers = [re.match(r"^([^\n]*?\bPage)\s+\d+\s*(?:\n|$)", page, re.I) for page in pages_text]
            if all(headers) and len({h[1] for h in headers if h}) == 1:
                pages_text = [page[h.end():] for page, h in zip(pages_text, headers) if h]
        combined = "\n".join(pages_text).strip()
        if len(combined) < 20:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "No extractable text found in PDF. This appears to be a scanned/image-based PDF "
                    "and OCR is not configured. Please upload a text-based PDF or .txt file."
                ),
            )
        return combined

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail=f"Unsupported file format '{ext}'. Allowed formats: .pdf, .txt",
    )


def parse_questions_from_text(raw_text: str) -> ExtractionResult:
    """Parse structured MCQ blocks from extracted text and validate each question."""
    parts = re.split(r"(?im)^[ \t]*answer[ \t]+key[ \t]*:?[ \t]*\r?$", raw_text, maxsplit=1)
    body = parts[0]
    keys: dict[int, list[str]] = {}
    if len(parts) == 2:
        for line in parts[1].splitlines():
            if re.fullmatch(r"(?:\s*\d+[.):]\s*[A-Za-z]\b\s*)+", line):
                for n, letter in re.findall(r"(\d+)[.):]\s*([A-Za-z])", line):
                    keys.setdefault(int(n), []).append(letter.upper())
    lines = body.splitlines()
    blocks: list[dict] = []
    current: Optional[dict] = None
    in_explanation = False

    for raw_line in lines:
        line = raw_line.strip()
        if not line:
            continue

        q_match = QUESTION_HEADER_RE.match(line)
        if q_match:
            if current is not None:
                blocks.append(current)
            num_str = q_match.group(1) or q_match.group(2) or q_match.group(3)
            q_text = (q_match.group(4) or "").strip()
            current = {
                "number": int(num_str) if num_str else len(blocks) + 1,
                "question_text": q_text,
                "options": [],
                "option_labels": [],
                "answer_raw": None,
                "explanation": None,
            }
            in_explanation = False
            continue

        if current is None:
            continue

        ans_match = ANSWER_RE.match(line)
        if ans_match:
            current["answer_raw"] = ans_match.group(1).strip()
            in_explanation = False
            continue

        exp_match = EXPLANATION_RE.match(line)
        if exp_match:
            current["explanation"] = exp_match.group(1).strip()
            in_explanation = True
            continue

        opt_match = OPTION_RE.match(line)
        if opt_match:
            label = (opt_match.group(1) or opt_match.group(2) or "").upper()
            opt_text = (opt_match.group(3) or "").strip()
            current["option_labels"].append(label)
            current["options"].append(opt_text)
            in_explanation = False
            continue

        # Continuation line
        if in_explanation and current["explanation"] is not None:
            current["explanation"] = f"{current['explanation']} {line}".strip()
        elif not current["options"] and current["answer_raw"] is None:
            current["question_text"] = f"{current['question_text']} {line}".strip()
        elif current["options"] and current["answer_raw"] is None:
            current["options"][-1] = f"{current['options'][-1]} {line}".strip()

    if current is not None:
        blocks.append(current)

    if not blocks:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Unsupported document layout: no question blocks detected. "
                "Expected format: 'Question 1: ...', options 'A. ...', and 'Correct Answer: A'."
            ),
        )

    numbers = Counter(block["number"] for block in blocks)
    seen_texts: set[str] = set()
    extracted: list[ExtractedQuestionItem] = []
    valid_count = 0
    needs_correction_count = 0
    duplicate_count = 0
    failed_count = 0

    for idx, blk in enumerate(blocks, start=1):
        q_text = blk["question_text"].strip()
        labels: list[str] = blk["option_labels"]
        options: list[str] = blk["options"]
        ans_raw: Optional[str] = blk["answer_raw"]
        entries = keys.get(blk["number"], [])
        if entries:
            # Ambiguous or conflicting answers must stay pending review.
            if len(entries) != 1 or numbers[blk["number"]] != 1:
                ans_raw = None
            elif not ans_raw or ans_raw.strip().upper().strip("().") == entries[0]:
                ans_raw = entries[0]
            else:
                ans_raw = None

        v_status: ValidationStatus = "valid"
        v_note: Optional[str] = None
        correct_idx: Optional[int] = None

        if not q_text:
            v_status = "malformed"
            v_note = "Question text is empty."
        elif len(options) < 2:
            v_status = "malformed"
            v_note = f"At least 2 options are required (found {len(options)})."
        elif len(set(labels)) != len(labels):
            v_status = "malformed"
            v_note = "Duplicate option labels detected."
        else:
            norm_q = re.sub(r"\s+", " ", q_text.lower())
            if norm_q in seen_texts:
                v_status = "duplicate"
                v_note = "Duplicate question text detected in this document."
            seen_texts.add(norm_q)

            if v_status == "valid":
                if not ans_raw:
                    v_status = "needs_correction"
                    v_note = "Missing Correct Answer in source document."
                else:
                    # Extract leading letter e.g. 'B' or 'B.' or 'B) Paris'
                    lead_match = re.match(r"^\(?([A-Za-z])\)?(?:[.)\s]|$)", ans_raw.strip())
                    if not lead_match:
                        v_status = "needs_correction"
                        v_note = f"Ambiguous answer format '{ans_raw}'."
                    else:
                        ans_label = lead_match.group(1).upper()
                        if ans_label not in labels:
                            v_status = "needs_correction"
                            v_note = f"Answer '{ans_label}' does not match available options ({', '.join(labels)})."
                        else:
                            correct_idx = labels.index(ans_label)

        is_approved = v_status == "valid"
        if v_status == "valid":
            valid_count += 1
        elif v_status == "needs_correction":
            needs_correction_count += 1
        elif v_status == "duplicate":
            duplicate_count += 1
        else:
            failed_count += 1

        extracted.append(
            ExtractedQuestionItem(
                number=idx,
                question_text=q_text or f"[Empty Question {idx}]",
                options=options,
                option_labels=labels,
                correct_option_index=correct_idx,
                explanation=blk["explanation"],
                validation_status=v_status,
                validation_note=v_note,
                is_approved=is_approved,
            )
        )

    return ExtractionResult(
        raw_text_length=len(raw_text),
        total_detected=len(extracted),
        valid_count=valid_count,
        needs_correction_count=needs_correction_count,
        duplicate_count=duplicate_count,
        failed_count=failed_count,
        questions=extracted,
    )
