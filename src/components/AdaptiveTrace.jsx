import { Card, StatusBadge, Table } from './index.js';
import { PlanChain } from './ExecutionPlan.jsx';
import { TABLES } from '../engine/pipeline.js';
import { fmt, fmtQ } from '../utils/formatters.js';

const name = op => op.replace(/^(Scan|Join) (\w+)$/, (_, k, t) => `${k} ${TABLES[t]}`);

export default function AdaptiveTrace({ result, threshold }) {
  const { adaptive, initialPlan } = result;
  const columns = [
    { key: 'step', header: '#' },
    { key: 'opName', header: 'Operation' },
    { key: 'estF', header: 'Estimated rows' },
    { key: 'actF', header: 'Observed rows' },
    { key: 'qF', header: 'Q-error' },
    { key: 'phys', header: 'Operator / physical run' },
    { key: 'costF', header: 'Abstract cost' },
    { key: 'status', header: 'Decision', render: r => <StatusBadge tone={r.exceeded ? 'warning' : 'success'}>{r.action}</StatusBadge> }
  ];
  const rows = adaptive.trace.map((t, i) => ({ ...t, id: i, step: i + 1, opName: name(t.op), estF: fmt(t.est), actF: fmt(t.act), qF: fmtQ(t.q),
    phys: t.kind === 'join' ? `${t.method === 'HJ' ? 'Hash Join' : 'Nested Loop'} — ${t.physical}; ${fmt(t.comparisons)} ops` : 'Sequential scan of filtered rows', costF: t.kind === 'join' ? fmt(t.cost) : '–' }));
  return (
    <Card title="3 · Adaptive execution" subtitle={`Threshold: Q-error > ${threshold}. Each scan and join is physically executed on the in-memory data; observed rows are compared with the estimates.`}>
      <h4 className="sub-h">Initial plan</h4>
      <PlanChain order={initialPlan.order} methods={initialPlan.methods} cards={initialPlan.cards} />
      <h4 className="sub-h">Execution trace</h4>
      <Table columns={columns} rows={rows} />
      <h4 className="sub-h">Error detection and re-optimization</h4>
      {adaptive.events.length === 0 ? (
        <p><StatusBadge tone="success">No correction needed</StatusBadge> Every observation stayed within the threshold, so the original plan ran unchanged.</p>
      ) : adaptive.events.map((e, i) => (
        <div className="event" key={i}>
          <p>
            <StatusBadge tone="warning">Q-error {fmtQ(e.q)} &gt; {threshold}</StatusBadge>{' '}
            Observed statistics replaced the estimates; DP re-ran with <b>{e.prefix.map(t => TABLES[t]).join(' ⋈ ')}</b> fixed as the executed prefix.{' '}
            <StatusBadge tone={e.changed ? 'info' : 'neutral'}>{e.changed ? 'Remaining order changed' : 'Same remaining order kept'}</StatusBadge>
          </p>
          <p className="muted small">Remaining before: {e.remainingBefore.map(t => TABLES[t]).join(' → ') || '–'} · after: {e.remainingAfter.map(t => TABLES[t]).join(' → ') || '–'} · estimated total {fmt(e.estCostBefore)} → {fmt(e.estCostAfter)}</p>
        </div>
      ))}
      {adaptive.events.length > 0 && (<><h4 className="sub-h">Final executed plan</h4><PlanChain order={adaptive.order} methods={adaptive.methods} cards={adaptive.plan.cards} /></>)}
    </Card>
  );
}
