from __future__ import annotations

from fastapi import APIRouter, File, HTTPException, UploadFile, Form

from ..config import settings
from ..models import AuditRequest, AuditResponse, PreviewResponse
from ..services import gemini
from ..services.data_loader import coerce_positive_label, describe_columns, head_records, load_csv
from ..services.fairness import run_full_audit
from ..storage import DatasetRecord, store

router = APIRouter(prefix="/api", tags=["audit"])


@router.post("/upload", response_model=PreviewResponse)
async def upload_csv(file: UploadFile = File(...)) -> PreviewResponse:
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a .csv file.")
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty file.")
    try:
        df = load_csv(raw, settings.max_rows)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not parse CSV: {e}") from e

    if df.empty or df.shape[1] < 2:
        raise HTTPException(status_code=400, detail="CSV needs at least 2 columns and 1 row.")

    rec = DatasetRecord(dataset_id=store.new_id(), original=df)
    store.put(rec)
    return PreviewResponse(
        dataset_id=rec.dataset_id,
        rows=int(len(df)),
        columns=describe_columns(df),
        head=head_records(df),
    )


@router.post("/audit", response_model=AuditResponse)
def audit(req: AuditRequest) -> AuditResponse:
    try:
        rec = store.get(req.dataset_id)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e

    df = rec.original
    if req.target_column not in df.columns:
        raise HTTPException(status_code=400, detail=f"Target column '{req.target_column}' not found.")
    for a in req.protected_attributes:
        if a not in df.columns:
            raise HTTPException(status_code=400, detail=f"Protected attribute '{a}' not found.")
    if req.target_column in req.protected_attributes:
        raise HTTPException(status_code=400, detail="Target column cannot also be a protected attribute.")

    pos = coerce_positive_label(df[req.target_column], req.positive_label)
    try:
        audit_resp, _ = run_full_audit(df, req.target_column, req.protected_attributes, pos)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    audit_resp.dataset_id = req.dataset_id
    rec.target_column = req.target_column
    rec.protected_attributes = req.protected_attributes
    rec.positive_label = pos
    audit_resp.explanation = gemini.explain_audit(audit_resp)
    return audit_resp
