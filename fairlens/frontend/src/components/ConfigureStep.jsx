import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2, Target, Users } from 'lucide-react';
import { runAudit } from '../api.js';

export default function ConfigureStep({ preview, onBack, onAudited }) {
  const [target, setTarget] = useState(() => guessTarget(preview.columns));
  const [protectedAttrs, setProtectedAttrs] = useState(() => guessProtected(preview.columns));
  const [positiveLabel, setPositiveLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const targetCol = preview.columns.find((c) => c.name === target);
  const targetSamples = targetCol ? targetCol.sample_values : [];

  const eligibleProtected = useMemo(
    () =>
      preview.columns.filter(
        (c) => c.name !== target && c.unique_count >= 2 && c.unique_count <= 20
      ),
    [preview.columns, target]
  );

  function toggleProtected(name) {
    setProtectedAttrs((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  }

  async function submit() {
    if (!target) return setError('Pick a target column.');
    if (protectedAttrs.length === 0) return setError('Pick at least one protected attribute.');
    setError(null);
    setBusy(true);
    try {
      const result = await runAudit({
        datasetId: preview.dataset_id,
        targetColumn: target,
        protectedAttributes: protectedAttrs,
        positiveLabel,
      });
      onAudited({ target, protectedAttrs, positiveLabel }, result);
    } catch (e) {
      setError(e?.response?.data?.detail || e.message || 'Audit failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="pt-10 max-w-5xl mx-auto">
      <button onClick={onBack} className="btn-ghost mb-6">
        <ArrowLeft size={16} /> Back
      </button>

      <h2 className="heading text-3xl font-bold mb-2">Configure the audit</h2>
      <p className="text-slate-400 mb-8">
        {preview.rows.toLocaleString()} rows · {preview.columns.length} columns. Tell us which column
        represents the decision and which columns are protected attributes.
      </p>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-3">
            <Target size={16} className="text-accent-violet" />
            <h3 className="font-semibold heading">Target column (the decision)</h3>
          </div>
          <select
            className="input"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="">— select —</option>
            {preview.columns.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.dtype}, {c.unique_count} unique)
              </option>
            ))}
          </select>

          {targetCol && (
            <div className="mt-3">
              <div className="text-xs uppercase tracking-widest text-slate-500 mb-1">
                Positive label (favorable outcome — optional)
              </div>
              <div className="flex flex-wrap gap-2">
                {targetSamples.map((v) => (
                  <button
                    type="button"
                    key={String(v)}
                    onClick={() => setPositiveLabel(String(v))}
                    className={`chip cursor-pointer ${
                      positiveLabel === String(v)
                        ? 'border-accent-violet bg-accent-violet/20 text-accent-violet'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {String(v)}
                  </button>
                ))}
              </div>
              <div className="text-xs text-slate-500 mt-2">
                If left blank, FAIRLENS guesses (e.g. <em>Yes/1/Approved/Hire</em>).
              </div>
            </div>
          )}
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-2 mb-3">
            <Users size={16} className="text-accent-cyan" />
            <h3 className="font-semibold heading">Protected attributes</h3>
          </div>
          <div className="text-xs text-slate-500 mb-3">
            Pick the columns whose groups should not be disadvantaged by the model
            (e.g. gender, race, age band). Showing categorical-like columns only.
          </div>
          <div className="grid grid-cols-2 gap-2 max-h-64 overflow-auto pr-1">
            {eligibleProtected.length === 0 && (
              <div className="text-sm text-slate-400 col-span-2">
                No categorical columns detected (besides the target).
              </div>
            )}
            {eligibleProtected.map((c) => {
              const active = protectedAttrs.includes(c.name);
              return (
                <button
                  type="button"
                  key={c.name}
                  onClick={() => toggleProtected(c.name)}
                  className={`text-left rounded-xl border px-3 py-2.5 transition
                    ${active
                      ? 'border-accent-cyan bg-accent-cyan/10'
                      : 'border-white/10 bg-white/5 hover:bg-white/10'}`}
                >
                  <div className="font-medium text-sm">{c.name}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {c.unique_count} groups · {c.dtype}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-6 card p-5 overflow-hidden">
        <div className="text-xs uppercase tracking-widest text-slate-500 mb-2">Preview</div>
        <div className="overflow-auto scroll-shadow">
          <table className="text-xs min-w-full">
            <thead>
              <tr className="text-slate-400">
                {preview.columns.map((c) => (
                  <th
                    key={c.name}
                    className={`text-left px-2 py-2 font-medium ${
                      c.name === target ? 'text-accent-violet' : ''
                    } ${protectedAttrs.includes(c.name) ? 'text-accent-cyan' : ''}`}
                  >
                    {c.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {preview.head.map((row, i) => (
                <tr key={i} className="border-t border-white/5">
                  {preview.columns.map((c) => (
                    <td key={c.name} className="px-2 py-1.5 text-slate-200 whitespace-nowrap">
                      {row[c.name] === null || row[c.name] === undefined ? '—' : String(row[c.name])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-accent-rose/40 bg-accent-rose/10 px-4 py-3 text-sm text-accent-rose">
          {error}
        </div>
      )}

      <div className="mt-6 flex justify-end">
        <button onClick={submit} disabled={busy} className="btn-primary text-base px-5 py-3">
          {busy ? (
            <>
              <Loader2 size={18} className="animate-spin" /> Auditing…
            </>
          ) : (
            <>
              Run audit <ArrowRight size={18} />
            </>
          )}
        </button>
      </div>
    </section>
  );
}

function guessTarget(cols) {
  const preferred = ['target', 'label', 'outcome', 'decision', 'hired', 'approved', 'class', 'y'];
  const lc = cols.map((c) => c.name.toLowerCase());
  for (const p of preferred) {
    const i = lc.indexOf(p);
    if (i >= 0) return cols[i].name;
  }
  const binary = cols.find((c) => c.is_binary_like);
  return binary ? binary.name : cols[cols.length - 1]?.name || '';
}

function guessProtected(cols) {
  const preferred = ['gender', 'sex', 'race', 'ethnicity', 'age', 'age_group', 'age_band', 'religion'];
  const out = [];
  for (const c of cols) {
    const n = c.name.toLowerCase();
    if (preferred.some((p) => n.includes(p)) && c.unique_count >= 2 && c.unique_count <= 20) {
      out.push(c.name);
    }
  }
  return out;
}
