"""In-memory dataset registry. Single-instance Cloud Run is fine for the prototype."""
from __future__ import annotations

import io
import threading
import uuid
from dataclasses import dataclass, field
from typing import Optional

import pandas as pd


@dataclass
class DatasetRecord:
    dataset_id: str
    original: pd.DataFrame
    remediated: Optional[pd.DataFrame] = None
    target_column: str = ""
    protected_attributes: list[str] = field(default_factory=list)
    positive_label: object = 1
    feature_columns: list[str] = field(default_factory=list)


class DatasetStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._items: dict[str, DatasetRecord] = {}

    def put(self, record: DatasetRecord) -> None:
        with self._lock:
            self._items[record.dataset_id] = record

    def get(self, dataset_id: str) -> DatasetRecord:
        with self._lock:
            if dataset_id not in self._items:
                raise KeyError(f"unknown dataset_id: {dataset_id}")
            return self._items[dataset_id]

    def new_id(self) -> str:
        return uuid.uuid4().hex[:12]


store = DatasetStore()


def df_to_csv_bytes(df: pd.DataFrame) -> bytes:
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    return buf.getvalue().encode("utf-8")
