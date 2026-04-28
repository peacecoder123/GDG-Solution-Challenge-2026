"""Fairness audit engine: trains a baseline model and computes group-level metrics."""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from fairlearn.metrics import (
    MetricFrame,
    demographic_parity_difference,
    equalized_odds_difference,
    selection_rate,
)
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from ..models import AttributeAudit, AuditResponse, GroupMetric


def build_pipeline(features: pd.DataFrame) -> Pipeline:
    numeric_cols = features.select_dtypes(include=[np.number]).columns.tolist()
    cat_cols = [c for c in features.columns if c not in numeric_cols]
    pre = ColumnTransformer(
        transformers=[
            (
                "num",
                Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())]),
                numeric_cols,
            ),
            (
                "cat",
                Pipeline(
                    [
                        ("imp", SimpleImputer(strategy="most_frequent")),
                        ("oh", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
                    ]
                ),
                cat_cols,
            ),
        ],
        remainder="drop",
    )
    return Pipeline([("pre", pre), ("clf", LogisticRegression(max_iter=400, n_jobs=None))])


def _binarize(y: pd.Series, positive_label: Any) -> np.ndarray:
    return (y == positive_label).astype(int).to_numpy()


def fit_and_predict(
    df: pd.DataFrame,
    target_column: str,
    protected_attributes: list[str],
    positive_label: Any,
) -> dict[str, Any]:
    feature_cols = [c for c in df.columns if c not in [target_column]]
    X = df[feature_cols].copy()
    y = _binarize(df[target_column], positive_label)

    if y.sum() == 0 or y.sum() == len(y):
        raise ValueError(
            "Target column has only one class after binarization — pick a different positive label."
        )

    sensitive = df[protected_attributes].copy()

    X_train, X_test, y_train, y_test, s_train, s_test, idx_train, idx_test = train_test_split(
        X,
        y,
        sensitive,
        np.arange(len(df)),
        test_size=0.3,
        random_state=42,
        stratify=y,
    )

    pipe = build_pipeline(X_train)
    pipe.fit(X_train, y_train)
    y_pred = pipe.predict(X_test)
    y_score = pipe.predict_proba(X_test)[:, 1]
    accuracy = float(accuracy_score(y_test, y_pred))

    return {
        "pipeline": pipe,
        "accuracy": accuracy,
        "y_test": y_test,
        "y_pred": y_pred,
        "y_score": y_score,
        "sensitive_test": s_test.reset_index(drop=True),
        "feature_columns": feature_cols,
    }


def _safe_ratio(values: list[float]) -> float:
    finite = [v for v in values if np.isfinite(v)]
    if not finite:
        return 0.0
    mx = max(finite)
    mn = min(finite)
    if mx == 0:
        return 0.0
    return float(mn / mx)


def _risk_for(dp_diff: float, di_ratio: float, eo_diff: float | None) -> tuple[str, str]:
    reasons: list[str] = []
    risk = "green"
    if di_ratio < 0.8 or dp_diff > 0.2:
        risk = "red"
        reasons.append("Disparate impact below the 80% rule (4/5 rule).")
    elif di_ratio < 0.9 or dp_diff > 0.1:
        risk = "amber"
        reasons.append("Selection rates differ noticeably between groups.")
    if eo_diff is not None and eo_diff > 0.15:
        if risk != "red":
            risk = "amber" if risk == "green" else risk
        reasons.append("Error rates (TPR/FPR) differ across groups (equalized odds gap).")
    if not reasons:
        reasons.append("Group selection rates and error rates are within acceptable bounds.")
    return risk, " ".join(reasons)


def attribute_audit(
    attribute: str,
    sensitive: pd.Series,
    y_true: np.ndarray,
    y_pred: np.ndarray,
) -> AttributeAudit:
    sensitive = sensitive.fillna("(missing)").astype(str)

    sel = MetricFrame(metrics=selection_rate, y_true=y_true, y_pred=y_pred, sensitive_features=sensitive)

    def _tpr(yt: np.ndarray, yp: np.ndarray) -> float:
        pos = yt == 1
        return float(yp[pos].mean()) if pos.any() else float("nan")

    def _fpr(yt: np.ndarray, yp: np.ndarray) -> float:
        neg = yt == 0
        return float(yp[neg].mean()) if neg.any() else float("nan")

    def _acc(yt: np.ndarray, yp: np.ndarray) -> float:
        return float((yt == yp).mean()) if len(yt) else float("nan")

    mf = MetricFrame(
        metrics={"tpr": _tpr, "fpr": _fpr, "acc": _acc, "sel": selection_rate},
        y_true=y_true,
        y_pred=y_pred,
        sensitive_features=sensitive,
    )

    counts = sensitive.value_counts().to_dict()
    groups: list[GroupMetric] = []
    sel_rates: list[float] = []
    for group_value, row in mf.by_group.iterrows():
        sr = float(row["sel"]) if not np.isnan(row["sel"]) else 0.0
        sel_rates.append(sr)
        groups.append(
            GroupMetric(
                group=str(group_value),
                n=int(counts.get(group_value, 0)),
                selection_rate=sr,
                true_positive_rate=None if np.isnan(row["tpr"]) else float(row["tpr"]),
                false_positive_rate=None if np.isnan(row["fpr"]) else float(row["fpr"]),
                accuracy=None if np.isnan(row["acc"]) else float(row["acc"]),
            )
        )

    dp_diff = float(demographic_parity_difference(y_true, y_pred, sensitive_features=sensitive))
    di_ratio = _safe_ratio(sel_rates)
    try:
        eo_diff = float(equalized_odds_difference(y_true, y_pred, sensitive_features=sensitive))
    except Exception:
        eo_diff = None

    risk, reason = _risk_for(dp_diff, di_ratio, eo_diff)

    return AttributeAudit(
        attribute=attribute,
        groups=groups,
        demographic_parity_difference=dp_diff,
        disparate_impact_ratio=di_ratio,
        equalized_odds_difference=eo_diff,
        risk=risk,
        risk_reason=reason,
    )


def overall_risk(attrs: list[AttributeAudit]) -> str:
    levels = {"green": 0, "amber": 1, "red": 2}
    worst = max((levels[a.risk] for a in attrs), default=0)
    return ["green", "amber", "red"][worst]


def summary_stats(df: pd.DataFrame, target_column: str, positive_label: Any) -> dict[str, Any]:
    y = (df[target_column] == positive_label).astype(int)
    return {
        "rows": int(len(df)),
        "columns": int(df.shape[1]),
        "positive_rate_overall": float(y.mean()),
        "missing_cells": int(df.isna().sum().sum()),
    }


def run_full_audit(
    df: pd.DataFrame,
    target_column: str,
    protected_attributes: list[str],
    positive_label: Any,
) -> tuple[AuditResponse, dict[str, Any]]:
    fit = fit_and_predict(df, target_column, protected_attributes, positive_label)
    audits: list[AttributeAudit] = []
    for attr in protected_attributes:
        audits.append(
            attribute_audit(
                attr,
                fit["sensitive_test"][attr],
                fit["y_test"],
                fit["y_pred"],
            )
        )
    response = AuditResponse(
        dataset_id="",
        overall_risk=overall_risk(audits),
        target_column=target_column,
        positive_label=positive_label,
        attributes=audits,
        model_accuracy=fit["accuracy"],
        explanation="",
        summary_stats=summary_stats(df, target_column, positive_label),
    )
    return response, fit
