const TONES = {
  cyan: 'border-accent-cyan/30 bg-accent-cyan/10 text-accent-cyan',
  violet: 'border-accent-violet/30 bg-accent-violet/10 text-accent-violet',
  amber: 'border-accent-amber/30 bg-accent-amber/10 text-accent-amber',
  lime: 'border-accent-lime/30 bg-accent-lime/10 text-accent-lime',
  rose: 'border-accent-rose/30 bg-accent-rose/10 text-accent-rose',
};

export default function MetricCard({ label, value, tone = 'cyan' }) {
  return (
    <div className={`rounded-xl border ${TONES[tone]} p-3`}>
      <div className="text-[10px] uppercase tracking-widest opacity-70">{label}</div>
      <div className="text-xl font-bold mt-1 text-slate-100">{value}</div>
    </div>
  );
}
