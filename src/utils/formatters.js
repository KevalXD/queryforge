export const fmt = n => (Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '–');
export const fmtQ = q => (Number.isFinite(q) ? `${q.toFixed(2)}×` : '–');
export const pct = (a, b) => (b ? `${(Math.abs(a / b) * 100).toFixed(1)}%` : '0.0%');
