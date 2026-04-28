"""Gemini-powered narrative explanations of audit findings."""
from __future__ import annotations

import json
import logging
from typing import Any

import google.generativeai as genai

from ..config import settings
from ..models import AuditResponse

logger = logging.getLogger(__name__)

_configured = False


def _ensure_configured() -> bool:
    global _configured
    if _configured:
        return True
    if not settings.gemini_api_key:
        return False
    genai.configure(api_key=settings.gemini_api_key)
    _configured = True
    return True


def _audit_to_compact(audit: AuditResponse) -> dict[str, Any]:
    return {
        "overall_risk": audit.overall_risk,
        "target_column": audit.target_column,
        "positive_label": str(audit.positive_label),
        "model_accuracy": round(audit.model_accuracy, 3),
        "summary": audit.summary_stats,
        "attributes": [
            {
                "attribute": a.attribute,
                "risk": a.risk,
                "demographic_parity_difference": round(a.demographic_parity_difference, 3),
                "disparate_impact_ratio": round(a.disparate_impact_ratio, 3),
                "equalized_odds_difference": (
                    round(a.equalized_odds_difference, 3) if a.equalized_odds_difference is not None else None
                ),
                "groups": [
                    {
                        "group": g.group,
                        "n": g.n,
                        "selection_rate": round(g.selection_rate, 3),
                        "tpr": round(g.true_positive_rate, 3) if g.true_positive_rate is not None else None,
                        "fpr": round(g.false_positive_rate, 3) if g.false_positive_rate is not None else None,
                    }
                    for g in a.groups
                ],
            }
            for a in audit.attributes
        ],
    }


def explain_audit(audit: AuditResponse) -> str:
    if not _ensure_configured():
        return _fallback_audit_explanation(audit)
    prompt = (
        "You are FAIRLENS, an AI fairness auditor. Given the JSON audit below, write a short, "
        "plain-English summary (4-6 sentences) for a non-technical stakeholder. "
        "Cover: (1) the overall fairness risk, (2) which protected attribute is most concerning and why "
        "(cite the disparate impact ratio and the 80% / 4-5 rule when relevant), "
        "(3) one concrete recommended remediation (SMOTE rebalance OR threshold calibration). "
        "Avoid jargon, no markdown headers, no bullet points.\n\n"
        f"AUDIT_JSON:\n{json.dumps(_audit_to_compact(audit), indent=2)}"
    )
    try:
        model = genai.GenerativeModel(settings.gemini_model)
        resp = model.generate_content(prompt)
        return (resp.text or "").strip() or _fallback_audit_explanation(audit)
    except Exception as e:
        logger.warning("Gemini call failed: %s", e)
        return _fallback_audit_explanation(audit)


def explain_remediation(before: AuditResponse, after: AuditResponse, technique: str) -> str:
    if not _ensure_configured():
        return _fallback_remediation_explanation(before, after, technique)
    prompt = (
        "You are FAIRLENS. Compare the BEFORE and AFTER fairness audits below and explain in 3-5 sentences "
        f"how the '{technique}' remediation changed fairness. Mention the disparate impact ratio change "
        "and whether the overall risk improved. Be honest if the technique did not help. No markdown, no bullets.\n\n"
        f"BEFORE:\n{json.dumps(_audit_to_compact(before), indent=2)}\n\n"
        f"AFTER:\n{json.dumps(_audit_to_compact(after), indent=2)}"
    )
    try:
        model = genai.GenerativeModel(settings.gemini_model)
        resp = model.generate_content(prompt)
        return (resp.text or "").strip() or _fallback_remediation_explanation(before, after, technique)
    except Exception as e:
        logger.warning("Gemini call failed: %s", e)
        return _fallback_remediation_explanation(before, after, technique)


def _fallback_audit_explanation(audit: AuditResponse) -> str:
    worst = min(audit.attributes, key=lambda a: a.disparate_impact_ratio) if audit.attributes else None
    if not worst:
        return "Audit complete. No protected attributes were analyzed."
    rec = (
        "Apply SMOTE to rebalance the training data."
        if audit.summary_stats.get("positive_rate_overall", 0.5) < 0.3
        or audit.summary_stats.get("positive_rate_overall", 0.5) > 0.7
        else "Apply per-group threshold calibration to equalize selection rates."
    )
    return (
        f"Overall fairness risk is {audit.overall_risk.upper()}. The most concerning protected attribute is "
        f"'{worst.attribute}' with a disparate impact ratio of {worst.disparate_impact_ratio:.2f} "
        f"(values below 0.80 fail the four-fifths rule used by U.S. regulators). "
        f"Demographic parity difference is {worst.demographic_parity_difference:.2f}. "
        f"Recommended next step: {rec} (Gemini explanation unavailable — set FAIRLENS_GEMINI_API_KEY for narrative summaries.)"
    )


def _fallback_remediation_explanation(before: AuditResponse, after: AuditResponse, technique: str) -> str:
    b = min((a.disparate_impact_ratio for a in before.attributes), default=0.0)
    a = min((x.disparate_impact_ratio for x in after.attributes), default=0.0)
    delta = a - b
    direction = "improved" if delta > 0.01 else "did not meaningfully improve" if abs(delta) <= 0.01 else "worsened"
    return (
        f"Applied '{technique}'. Worst-attribute disparate impact ratio went from {b:.2f} to {a:.2f} "
        f"({direction}). Overall risk: {before.overall_risk.upper()} -> {after.overall_risk.upper()}. "
        f"(Gemini narrative unavailable — set FAIRLENS_GEMINI_API_KEY for richer explanations.)"
    )
