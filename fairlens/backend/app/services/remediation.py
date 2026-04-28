"""Remediation: SMOTE rebalancing & per-group threshold calibration."""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from imblearn.over_sampling import SMOTENC, SMOTE
from sklearn.model_selection import train_test_split

from .fairness import build_pipeline, attribute_audit, overall_risk, summary_stats
from ..models import AuditResponse, AttributeAudit


def _encode_for_smote(df: pd.DataFrame, target_column: str, positive_label: Any):
    """Returns (X_encoded, y_binary, cat_idx, decoders, original_columns)."""
    feature_cols = [c for c in df.columns if c != target_column]
    X = df[feature_cols].copy()
    y = (df[target_column] == positive_label).astype(int).to_numpy()

    decoders: dict[str, dict[int, Any]] = {}
    cat_idx: list[int] = []

    for i, col in enumerate(feature_cols):
        s = X[col]
        if not pd.api.types.is_numeric_dtype(s):
            cat_idx.append(i)
            cats = s.fillna("(missing)").astype(str).astype("category")
            decoders[col] = dict(enumerate(cats.cat.categories.tolist()))
            X[col] = cats.cat.codes.astype(int)
        else:
            X[col] = s.fillna(s.median())
    return X.to_numpy(), y, cat_idx, decoders, feature_cols


def apply_smote(df: pd.DataFrame, target_column: str, positive_label: Any) -> pd.DataFrame:
    X, y, cat_idx, decoders, feature_cols = _encode_for_smote(df, target_column, positive_label)
    n_pos, n_neg = int(y.sum()), int(len(y) - y.sum())
    if min(n_pos, n_neg) < 6:
        raise ValueError("Not enough minority samples to run SMOTE (need at least 6).")

    if cat_idx:
        sm = SMOTENC(categorical_features=cat_idx, random_state=42, k_neighbors=min(5, min(n_pos, n_neg) - 1))
    else:
        sm = SMOTE(random_state=42, k_neighbors=min(5, min(n_pos, n_neg) - 1))
    X_res, y_res = sm.fit_resample(X, y)

    df_res = pd.DataFrame(X_res, columns=feature_cols)
    for col, mapping in decoders.items():
        df_res[col] = df_res[col].round().astype(int).map(mapping).fillna("(missing)")

    target_values = np.where(y_res == 1, positive_label, _negative_label(df, target_column, positive_label))
    df_res[target_column] = target_values
    return df_res[df.columns.tolist()]


def _negative_label(df: pd.DataFrame, target_column: str, positive_label: Any) -> Any:
    uniques = df[target_column].dropna().unique().tolist()
    for u in uniques:
        if u != positive_label:
            return u
    return 0


def calibrate_thresholds(
    df: pd.DataFrame,
    target_column: str,
    protected_attribute: str,
    positive_label: Any,
) -> tuple[np.ndarray, np.ndarray, pd.Series, dict[str, float], float]:
    """Train baseline, then pick per-group thresholds that equalize selection rate."""
    feature_cols = [c for c in df.columns if c != target_column]
    X = df[feature_cols]
    y = (df[target_column] == positive_label).astype(int).to_numpy()
    sens = df[protected_attribute].fillna("(missing)").astype(str)

    X_tr, X_te, y_tr, y_te, s_tr, s_te = train_test_split(
        X, y, sens, test_size=0.3, random_state=42, stratify=y
    )
    pipe = build_pipeline(X_tr)
    pipe.fit(X_tr, y_tr)
    scores = pipe.predict_proba(X_te)[:, 1]

    target_rate = float(y_tr.mean())
    thresholds: dict[str, float] = {}
    y_pred = np.zeros_like(y_te)
    for grp in s_te.unique():
        mask = (s_te == grp).to_numpy()
        if mask.sum() == 0:
            continue
        grp_scores = scores[mask]
        sorted_scores = np.sort(grp_scores)[::-1]
        k = max(1, int(round(target_rate * len(sorted_scores))))
        k = min(k, len(sorted_scores))
        thr = sorted_scores[k - 1]
        thresholds[grp] = float(thr)
        y_pred[mask] = (grp_scores >= thr).astype(int)

    accuracy = float((y_pred == y_te).mean())
    return y_te, y_pred, s_te.reset_index(drop=True), thresholds, accuracy


def audit_after_threshold(
    df: pd.DataFrame,
    target_column: str,
    protected_attributes: list[str],
    primary_attribute: str,
    positive_label: Any,
) -> tuple[AuditResponse, dict[str, float]]:
    y_true, y_pred, sensitive_primary, thresholds, accuracy = calibrate_thresholds(
        df, target_column, primary_attribute, positive_label
    )

    n = len(y_true)
    feature_cols = [c for c in df.columns if c != target_column]
    X = df[feature_cols]
    sens_all = df[protected_attributes].fillna("(missing)").astype(str)
    _, _, _, _, s_te_all, _ = train_test_split(
        X,
        (df[target_column] == positive_label).astype(int).to_numpy(),
        sens_all,
        np.arange(len(df)),
        test_size=0.3,
        random_state=42,
        stratify=(df[target_column] == positive_label).astype(int).to_numpy(),
    )
    s_te_all = s_te_all.reset_index(drop=True)

    audits: list[AttributeAudit] = []
    for attr in protected_attributes:
        audits.append(attribute_audit(attr, s_te_all[attr], y_true, y_pred))

    return (
        AuditResponse(
            dataset_id="",
            overall_risk=overall_risk(audits),
            target_column=target_column,
            positive_label=positive_label,
            attributes=audits,
            model_accuracy=accuracy,
            explanation="",
            summary_stats=summary_stats(df, target_column, positive_label),
        ),
        thresholds,
    )
