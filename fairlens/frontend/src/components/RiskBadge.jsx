import { ShieldCheck, ShieldAlert, ShieldX } from 'lucide-react';

const config = {
  green: {
    label: 'Low risk',
    cls: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
    Icon: ShieldCheck,
  },
  amber: {
    label: 'Medium risk',
    cls: 'border-accent-amber/30 bg-accent-amber/10 text-accent-amber',
    Icon: ShieldAlert,
  },
  red: {
    label: 'High risk',
    cls: 'border-accent-rose/30 bg-accent-rose/10 text-accent-rose',
    Icon: ShieldX,
  },
};

export default function RiskBadge({ risk, large = false }) {
  const c = config[risk] || config.amber;
  const { Icon } = c;
  const sizeCls = large ? 'px-3 py-1.5 text-sm' : 'px-2.5 py-1 text-xs';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${c.cls} ${sizeCls}`}>
      <Icon size={large ? 16 : 13} /> {c.label}
    </span>
  );
}
