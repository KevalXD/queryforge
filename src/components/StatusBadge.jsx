const TONES = {
  active: 'success', done: 'success', approved: 'success', paid: 'success', open: 'info',
  pending: 'warning', review: 'warning', draft: 'neutral',
  failed: 'danger', rejected: 'danger', overdue: 'danger', closed: 'neutral'
};

/** <StatusBadge status="pending" /> – or force a tone: <StatusBadge tone="danger">Low stock</StatusBadge> */
export default function StatusBadge({ status, tone, children }) {
  const key = tone || TONES[String(status || '').toLowerCase()] || 'neutral';
  return <span className={`badge badge--${key}`}>{children ?? status}</span>;
}
