from __future__ import annotations

import io
from typing import Any

import numpy as np
import pandas as pd

from ..models import ColumnInfo


def load_csv(raw: bytes, max_rows: int) -> pd.DataFrame:
    df = pd.read_csv(io.BytesIO(raw))
    if len(df) > max_rows:
        df = df.sample(n=max_rows, random_state=42).reset_index(drop=True)
    df.columns = [str(c).strip() for c in df.columns]
    return df


def describe_columns(df: pd.DataFrame) -> list[ColumnInfo]:
    out: list[ColumnInfo] = []
    for col in df.columns:
        s = df[col]
        unique = s.nunique(dropna=True)
        sample = s.dropna().unique().tolist()[:5]
        sample = [_jsonable(v) for v in sample]
        is_numeric = pd.api.types.is_numeric_dtype(s)
        is_binary_like = unique == 2
        out.append(
            ColumnInfo(
                name=col,
                dtype=str(s.dtype),
                unique_count=int(unique),
                sample_values=sample,
                is_numeric=bool(is_numeric),
                is_binary_like=bool(is_binary_like),
            )
        )
    return out


def head_records(df: pd.DataFrame, n: int = 8) -> list[dict[str, Any]]:
    return [{k: _jsonable(v) for k, v in row.items()} for row in df.head(n).to_dict("records")]


def _jsonable(v: Any) -> Any:
    if v is None:
        return None
    if isinstance(v, (np.floating,)):
        if np.isnan(v):
            return None
        return float(v)
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.bool_,)):
        return bool(v)
    return v


def coerce_positive_label(series: pd.Series, positive_label: str | None) -> Any:
    """Pick the value that represents the 'positive' / favorable outcome."""
    uniques = series.dropna().unique().tolist()
    if positive_label is not None and positive_label != "":
        for u in uniques:
            if str(u) == str(positive_label):
                return u
    if pd.api.types.is_numeric_dtype(series):
        return max(uniques)
    pref = {"yes", "y", "true", "1", "approved", "hire", "positive", "good"}
    for u in uniques:
        if str(u).strip().lower() in pref:
            return u
    return sorted(uniques, key=lambda x: str(x))[-1]
