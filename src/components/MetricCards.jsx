export default function MetricCards({ items }) {
  return (
    <div className="grid grid-3">
      {items.map(m => (
        <div key={m.label} className={`metric ${m.tone || ''}`}>
          <span className="muted">{m.label}</span>
          <div className="stat">{m.value}</div>
          {m.note && <span className="muted small">{m.note}</span>}
        </div>
      ))}
    </div>
  );
}
