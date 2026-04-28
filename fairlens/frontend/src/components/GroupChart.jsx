import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid } from 'recharts';

const COLORS = ['#8B5CF6', '#22D3EE', '#FB7185', '#A3E635', '#FBBF24', '#F472B6', '#60A5FA'];

export default function GroupChart({ groups }) {
  const data = groups.map((g, i) => ({
    name: g.group.length > 14 ? g.group.slice(0, 13) + '…' : g.group,
    Selection: +(g.selection_rate * 100).toFixed(1),
    TPR: g.true_positive_rate != null ? +(g.true_positive_rate * 100).toFixed(1) : null,
    FPR: g.false_positive_rate != null ? +(g.false_positive_rate * 100).toFixed(1) : null,
    n: g.n,
    color: COLORS[i % COLORS.length],
  }));

  return (
    <div className="h-48 -ml-3 -mr-2">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis
            tick={{ fill: '#94A3B8', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            unit="%"
            domain={[0, 100]}
          />
          <Tooltip
            cursor={{ fill: 'rgba(255,255,255,0.04)' }}
            contentStyle={{
              background: '#0B1020',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 12,
              fontSize: 12,
            }}
            formatter={(v, name) => [`${v}%`, name]}
            labelFormatter={(l, payload) => {
              const n = payload?.[0]?.payload?.n;
              return n != null ? `${l} · n=${n}` : l;
            }}
          />
          <Bar dataKey="Selection" radius={[6, 6, 0, 0]}>
            {data.map((entry, idx) => (
              <Cell key={idx} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
