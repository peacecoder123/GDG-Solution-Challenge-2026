import { useState } from 'react';
import { Layers, SlidersHorizontal, Wand2 } from 'lucide-react';

export default function RemediationPanel({ attributes, busy, onApply }) {
  const [primary, setPrimary] = useState(attributes[0] || '');

  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-2">
          <Layers size={16} className="text-accent-cyan" />
          <h4 className="heading font-semibold">SMOTE — Synthetic Minority Over-sampling</h4>
        </div>
        <p className="text-sm text-slate-400 leading-relaxed mb-4">
          Generates plausible new minority-class rows using k-nearest-neighbor interpolation,
          rebalancing the dataset before training. Best when the target label is imbalanced
          (e.g. 90% / 10% split).
        </p>
        <button
          disabled={busy}
          onClick={() => onApply('smote')}
          className="btn-primary w-full justify-center"
        >
          <Wand2 size={16} /> Apply SMOTE
        </button>
      </div>

      <div className="card p-5">
        <div className="flex items-center gap-2 mb-2">
          <SlidersHorizontal size={16} className="text-accent-violet" />
          <h4 className="heading font-semibold">Threshold calibration — per-group</h4>
        </div>
        <p className="text-sm text-slate-400 leading-relaxed mb-3">
          Picks a different probability cut-off for each group of the chosen attribute so that
          their selection rates match the overall positive rate.
        </p>
        <select
          className="input mb-3"
          value={primary}
          onChange={(e) => setPrimary(e.target.value)}
        >
          {attributes.map((a) => (
            <option key={a} value={a}>
              Calibrate on: {a}
            </option>
          ))}
        </select>
        <button
          disabled={busy}
          onClick={() => onApply('threshold', primary)}
          className="btn-ghost w-full justify-center border-accent-violet/40 text-accent-violet hover:bg-accent-violet/10"
        >
          <SlidersHorizontal size={16} /> Calibrate thresholds
        </button>
      </div>
    </div>
  );
}
