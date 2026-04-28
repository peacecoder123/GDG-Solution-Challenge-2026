import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Sparkles, RotateCcw, Wand2, Download, Loader2, TrendingUp, AlertOctagon,
} from 'lucide-react';
import RiskBadge from './RiskBadge.jsx';
import MetricCard from './MetricCard.jsx';
import GroupChart from './GroupChart.jsx';
import RemediationPanel from './RemediationPanel.jsx';
import { downloadUrl, runRemediation } from '../api.js';

export default function AuditDashboard({ audit, config, preview, onAuditUpdated, onReset }) {
  const [remediation, setRemediation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function applyRemediation(technique, targetAttribute) {
    setBusy(true);
    setError(null);
    try {
      const result = await runRemediation({
        datasetId: audit.dataset_id,
        technique,
        targetAttribute,
      });
      setRemediation(result);
      onAuditUpdated(result.after);
    } catch (e) {
      setError(e?.response?.data?.detail || e.message || 'Remediation failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="pt-10">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h2 className="heading text-3xl font-bold mb-1">Audit results</h2>
          <p className="text-slate-400 text-sm">
            Target: <span className="text-slate-200">{audit.target_column}</span> · Positive:{' '}
            <span className="text-slate-200">{String(audit.positive_label)}</span> · Baseline accuracy:{' '}
            <span className="text-slate-200">{(audit.model_accuracy * 100).toFixed(1)}%</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a href={downloadUrl(audit.dataset_id)} className="btn-ghost">
            <Download size={16} /> Download dataset
          </a>
          <button onClick={onReset} className="btn-ghost">
            <RotateCcw size={16} /> New audit
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-4 card p-5 relative overflow-hidden"
        >
          <div className="text-xs uppercase tracking-widest text-slate-500 mb-3">Overall risk</div>
          <div className="flex items-center gap-3 mb-4">
            <RiskBadge risk={audit.overall_risk} large />
            <div className="text-slate-200 text-sm">
              {audit.overall_risk === 'red' && 'Significant bias detected — remediation strongly recommended.'}
              {audit.overall_risk === 'amber' && 'Some disparity detected — review and consider remediation.'}
              {audit.overall_risk === 'green' && 'No major fairness violations detected on test data.'}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <MetricCard
              label="Rows"
              value={audit.summary_stats.rows.toLocaleString()}
              tone="cyan"
            />
            <MetricCard
              label="Positive rate"
              value={`${(audit.summary_stats.positive_rate_overall * 100).toFixed(1)}%`}
              tone="violet"
            />
            <MetricCard
              label="Missing cells"
              value={audit.summary_stats.missing_cells.toLocaleString()}
              tone="amber"
            />
            <MetricCard
              label="Accuracy"
              value={`${(audit.model_accuracy * 100).toFixed(1)}%`}
              tone="lime"
            />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="lg:col-span-8 card p-5"
        >
          <div className="flex items-center gap-2 mb-3">
            <Sparkles size={16} className="text-accent-violet" />
            <h3 className="font-semibold heading">Gemini explanation</h3>
          </div>
          <p className="text-slate-200 leading-relaxed whitespace-pre-line">{audit.explanation}</p>
        </motion.div>
      </div>

      <h3 className="heading text-xl font-bold mt-10 mb-4 flex items-center gap-2">
        <TrendingUp size={20} className="text-accent-cyan" /> Per-attribute breakdown
      </h3>

      <div className="grid lg:grid-cols-2 gap-5">
        {audit.attributes.map((a) => (
          <AttributeCard key={a.attribute} attr={a} />
        ))}
      </div>

      <h3 className="heading text-xl font-bold mt-10 mb-4 flex items-center gap-2">
        <Wand2 size={20} className="text-accent-violet" /> Remediation
      </h3>

      <RemediationPanel
        attributes={audit.attributes.map((a) => a.attribute)}
        busy={busy}
        onApply={applyRemediation}
      />

      {error && (
        <div className="mt-4 rounded-xl border border-accent-rose/40 bg-accent-rose/10 px-4 py-3 text-sm text-accent-rose">
          <AlertOctagon size={14} className="inline mr-1" /> {error}
        </div>
      )}

      {busy && (
        <div className="mt-4 card p-5 flex items-center gap-3 text-slate-300">
          <Loader2 className="animate-spin text-accent-violet" /> Applying remediation and re-auditing…
        </div>
      )}

      {remediation && <RemediationResult result={remediation} />}
    </section>
  );
}

function AttributeCard({ attr }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between mb-2">
        <div className="heading font-semibold text-lg">{attr.attribute}</div>
        <RiskBadge risk={attr.risk} />
      </div>

      <div className="grid grid-cols-3 gap-2 mb-3">
        <Tile label="Disparate impact" value={attr.disparate_impact_ratio.toFixed(2)} hint="≥ 0.80 passes 4/5 rule" />
        <Tile label="DP difference" value={attr.demographic_parity_difference.toFixed(2)} hint="0 = perfect parity" />
        <Tile
          label="Eq. odds diff"
          value={attr.equalized_odds_difference != null ? attr.equalized_odds_difference.toFixed(2) : '—'}
          hint="lower is better"
        />
      </div>

      <GroupChart groups={attr.groups} />

      <div className="mt-3 text-xs text-slate-400 leading-relaxed">{attr.risk_reason}</div>
    </div>
  );
}

function Tile({ label, value, hint }) {
  return (
    <div className="rounded-xl bg-ink-900/60 border border-white/5 p-3">
      <div className="text-[10px] uppercase tracking-widest text-slate-500">{label}</div>
      <div className="text-lg font-bold mt-0.5">{value}</div>
      <div className="text-[10px] text-slate-500 mt-0.5">{hint}</div>
    </div>
  );
}

function RemediationResult({ result }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-6 card p-5"
    >
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="text-xs uppercase tracking-widest text-slate-500">After remediation</div>
          <div className="heading text-xl font-bold mt-1">
            {result.technique === 'smote' ? 'SMOTE rebalance' : 'Threshold calibration'}
          </div>
        </div>
        <a href={result.download_url} className="btn-primary">
          <Download size={16} /> Download fixed CSV
        </a>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Comparison label="Before" audit={result.before} />
        <Comparison label="After" audit={result.after} highlight />
      </div>

      <div className="mt-5 rounded-xl bg-ink-900/60 border border-white/5 p-4 text-sm text-slate-200 whitespace-pre-line leading-relaxed">
        <Sparkles size={14} className="inline text-accent-violet mr-1" />
        {result.notes}
      </div>
    </motion.div>
  );
}

function Comparison({ label, audit, highlight }) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        highlight ? 'border-accent-violet/40 bg-accent-violet/5' : 'border-white/10 bg-white/[0.02]'
      }`}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="text-xs uppercase tracking-widest text-slate-400">{label}</div>
        <RiskBadge risk={audit.overall_risk} />
      </div>
      <div className="space-y-1.5">
        {audit.attributes.map((a) => (
          <div key={a.attribute} className="flex items-center justify-between text-sm">
            <span className="text-slate-300">{a.attribute}</span>
            <span className="font-mono text-slate-200">
              DI {a.disparate_impact_ratio.toFixed(2)} · DP {a.demographic_parity_difference.toFixed(2)}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 text-xs text-slate-500">
        Accuracy: {(audit.model_accuracy * 100).toFixed(1)}%
      </div>
    </div>
  );
}
