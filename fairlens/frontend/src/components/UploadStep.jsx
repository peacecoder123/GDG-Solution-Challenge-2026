import { useRef, useState } from 'react';
import { Upload, ArrowLeft, FileSpreadsheet, Loader2 } from 'lucide-react';
import { uploadCsv } from '../api.js';

export default function UploadStep({ onBack, onUploaded }) {
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [filename, setFilename] = useState('');

  async function handleFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Please select a .csv file.');
      return;
    }
    setError(null);
    setBusy(true);
    setFilename(file.name);
    try {
      const preview = await uploadCsv(file);
      onUploaded(preview);
    } catch (e) {
      setError(e?.response?.data?.detail || e.message || 'Upload failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="pt-10 max-w-3xl mx-auto">
      <button onClick={onBack} className="btn-ghost mb-6">
        <ArrowLeft size={16} /> Back
      </button>

      <h2 className="heading text-3xl font-bold mb-2">Upload your dataset</h2>
      <p className="text-slate-400 mb-8">
        Drop a CSV containing the historical decisions or labels and at least one protected attribute
        (gender, race, age band, etc.). FAIRLENS handles up to 200,000 rows.
      </p>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        onClick={() => inputRef.current?.click()}
        className={`card p-12 cursor-pointer text-center transition border-2 border-dashed
          ${drag ? 'border-accent-violet bg-accent-violet/10' : 'border-white/10 hover:border-white/30'}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />

        {busy ? (
          <div className="flex flex-col items-center gap-3">
            <Loader2 size={36} className="text-accent-violet animate-spin" />
            <div className="text-slate-300 font-medium">Parsing {filename}…</div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-accent-violet to-accent-cyan grid place-items-center shadow-glow">
              <Upload size={26} className="text-white" />
            </div>
            <div className="text-lg font-semibold heading">Drop a CSV here, or click to browse</div>
            <div className="text-sm text-slate-400">UTF-8, comma-separated, first row = headers</div>
          </div>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-accent-rose/40 bg-accent-rose/10 px-4 py-3 text-sm text-accent-rose">
          {error}
        </div>
      )}

      <div className="mt-6 card p-5 flex items-start gap-3">
        <FileSpreadsheet size={20} className="text-accent-cyan mt-0.5" />
        <div className="text-sm text-slate-300 leading-relaxed">
          <span className="font-semibold text-white">No CSV handy?</span> Try the included{' '}
          <code className="bg-ink-800 px-1.5 py-0.5 rounded text-xs">sample_data/hiring.csv</code> —
          a synthetic hiring dataset with deliberate gender bias, perfect for demoing the audit and
          remediation flow.
        </div>
      </div>
    </section>
  );
}
