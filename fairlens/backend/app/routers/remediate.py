from __future__ import annotations

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from ..models import RemediateRequest, RemediateResponse
from ..services import gemini
from ..services.fairness import run_full_audit
from ..services.remediation import apply_smote, audit_after_threshold
from ..storage import df_to_csv_bytes, store

router = APIRouter(prefix="/api", tags=["remediate"])


@router.post("/remediate", response_model=RemediateResponse)
def remediate(req: RemediateRequest) -> RemediateResponse:
    try:
        rec = store.get(req.dataset_id)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e

    if not rec.target_column or not rec.protected_attributes:
        raise HTTPException(
            status_code=400,
            detail="Run /api/audit first so target column & protected attributes are known.",
        )

    df = rec.original
    target = rec.target_column
    pos = rec.positive_label
    attrs = rec.protected_attributes

    before, _ = run_full_audit(df, target, attrs, pos)
    before.dataset_id = req.dataset_id

    technique = req.technique.lower().strip()
    if technique == "smote":
        try:
            new_df = apply_smote(df, target, pos)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e
        rec.remediated = new_df
        after, _ = run_full_audit(new_df, target, attrs, pos)
        notes_extra = (
            f"SMOTE rebalanced the dataset from {len(df):,} to {len(new_df):,} rows by synthesizing "
            "minority-class samples (k-nearest-neighbor interpolation)."
        )
    elif technique == "threshold":
        primary = req.target_attribute or attrs[0]
        if primary not in attrs:
            raise HTTPException(
                status_code=400, detail=f"target_attribute must be one of {attrs}"
            )
        rec.remediated = df.copy()
        after, thresholds = audit_after_threshold(df, target, attrs, primary, pos)
        thr_txt = ", ".join(f"{g}={t:.2f}" for g, t in thresholds.items())
        notes_extra = (
            f"Per-group decision thresholds calibrated on '{primary}' "
            f"to equalize selection rates: {thr_txt}."
        )
    else:
        raise HTTPException(status_code=400, detail="technique must be 'smote' or 'threshold'.")

    after.dataset_id = req.dataset_id
    explanation = gemini.explain_remediation(before, after, technique)

    return RemediateResponse(
        dataset_id=req.dataset_id,
        technique=technique,
        before=before,
        after=after,
        notes=f"{notes_extra}\n\n{explanation}",
        download_url=f"/api/download/{req.dataset_id}",
    )


@router.get("/download/{dataset_id}")
def download(dataset_id: str) -> Response:
    try:
        rec = store.get(dataset_id)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    df = rec.remediated if rec.remediated is not None else rec.original
    csv_bytes = df_to_csv_bytes(df)
    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="fairlens_{dataset_id}.csv"'},
    )
