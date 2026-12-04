import { fmt } from '../utils/formatters.js';

function Bars({ title, rows, highlight }) {
  const max = Math.max(1, ...rows.map(r => r.count));
  return (
    <div>
      <h4 className="sub-h">{title}</h4>
      {rows.map(r => (
        <div className="hrow" key={r.label}>
          <span className={highlight === r.label ? 'hl' : ''}>{r.label}</span>
          <div className="hbar"><i className={highlight === r.label ? 'hl' : ''} style={{ width: `${(r.count / max) * 100}%` }} /></div>
          <span className="num">{fmt(r.count)}</span>
        </div>
      ))}
    </div>
  );
}

export default function Histogram({ stats, query }) {
  const h = stats.histograms;
  const cat = o => Object.entries(o.counts).map(([label, count]) => ({ label, count }));
  const val = h.orderValue.buckets.map(b => ({ label: `${b.lo}–${b.hi - 1}`, count: b.count }));
  const sel = h.orderValue.buckets.find(b => query.minValue >= b.lo && query.minValue < b.hi);
  return (
    <div className="grid grid-3">
      <Bars title="Orders by region" rows={cat(h.region)} highlight={query.region} />
      <Bars title="Orders by channel" rows={cat(h.channel)} highlight={query.channel} />
      <Bars title="Order value (equi-width, skewed)" rows={val} highlight={sel && `${sel.lo}–${sel.hi - 1}`} />
    </div>
  );
}
