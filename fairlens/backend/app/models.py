from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel, Field


class ColumnInfo(BaseModel):
    name: str
    dtype: str
    unique_count: int
    sample_values: list[Any]
    is_numeric: bool
    is_binary_like: bool


class PreviewResponse(BaseModel):
    dataset_id: str
    rows: int
    columns: list[ColumnInfo]
    head: list[dict[str, Any]]


class AuditRequest(BaseModel):
    dataset_id: str
    target_column: str
    protected_attributes: list[str]
    positive_label: Optional[str] = None


class GroupMetric(BaseModel):
    group: str
    n: int
    selection_rate: float
    true_positive_rate: Optional[float] = None
    false_positive_rate: Optional[float] = None
    accuracy: Optional[float] = None


class AttributeAudit(BaseModel):
    attribute: str
    groups: list[GroupMetric]
    demographic_parity_difference: float
    disparate_impact_ratio: float
    equalized_odds_difference: Optional[float] = None
    risk: str  # "green" | "amber" | "red"
    risk_reason: str


class AuditResponse(BaseModel):
    dataset_id: str
    overall_risk: str
    target_column: str
    positive_label: Any
    attributes: list[AttributeAudit]
    model_accuracy: float
    explanation: str
    summary_stats: dict[str, Any]


class RemediateRequest(BaseModel):
    dataset_id: str
    technique: str = Field(..., description="'smote' or 'threshold'")
    target_attribute: Optional[str] = None  # for threshold calibration
    smote_strategy: str = "auto"


class RemediateResponse(BaseModel):
    dataset_id: str
    technique: str
    before: AuditResponse
    after: AuditResponse
    notes: str
    download_url: str
