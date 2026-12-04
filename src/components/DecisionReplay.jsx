import { useMemo, useState } from 'react';
import { Button, Modal, StatusBadge } from './index.js';
import { TABLES } from '../engine/pipeline.js';
import { fmt, fmtQ } from '../utils/formatters.js';

const title = table => TABLES[table] || table;
const order = list => list.map(title).join(' → ') || 'Complete';

function PlanLane({ label, prefix, remaining, changed, tone }) {
  return <div className={`replay-plan replay-plan--${tone}`}>
    <span className="replay-plan__label">{label}</span>
    <div className="replay-plan__row"><span className="replay-plan__tag">Executed prefix</span><b>{order(prefix)}</b></div>
    <div className={changed ? 'replay-plan__row replay-plan__row--changed' : 'replay-plan__row'}><span className="replay-plan__tag">Remaining work</span><b>{order(remaining)}</b></div>
  </div>;
}

export default function DecisionReplay({ result, threshold }) {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState(0);
  const [eventIndex, setEventIndex] = useState(0);
  const { adaptive, initialPlan, estimates, baseline } = result;
  const events = adaptive.events;
  const observed = useMemo(() => adaptive.trace.find(t => t.exceeded) || adaptive.trace.reduce((best, t) => t.q > best.q ? t : best, adaptive.trace[0]), [adaptive.trace]);
  const event = events[eventIndex] || null;
  const changed = events.some(e => e.changed);
  const stages = ['Initial estimate', 'Observed reality', 'Threshold breach', 'Executed prefix', 'DP re-optimization', 'Final outcome'];
  const stepContent = [
    <div className="replay-detail" key="estimate"><span className="eyebrow">The optimizer starts here</span><h3>{fmt(result.baseCards.orders)} estimated Orders rows</h3><p>The initial plan uses the {result.options.method === 'sketch' ? 'composite Count-Min Sketch' : 'independence'} estimate and selects <b>{order(initialPlan.order)}</b> at an estimated abstract cost of <b>{fmt(initialPlan.totalCost)}</b>.</p></div>,
    <div className="replay-detail" key="observed"><span className="eyebrow">Physical execution reports back</span><h3>{fmt(observed?.act)} observed vs {fmt(observed?.est)} estimated rows</h3><p>{observed ? `${observed.op.replace(/\w+$/, m => title(m))} produced the actual cardinality used by the adaptive executor.` : 'No execution observation is available.'} The full filtered Orders scan contains <b>{fmt(estimates.actual)}</b> rows.</p></div>,
    <div className="replay-detail" key="threshold"><span className="eyebrow">Decision rule</span><h3>{fmtQ(observed?.q)} Q-error {observed?.q > threshold ? 'exceeds' : 'stays within'} the {threshold}× threshold</h3><p>{events.length ? 'The threshold breach triggered a statistics update and a constrained DP re-optimization.' : 'No observation crossed the configured threshold, so the optimizer correctly retained its original plan.'}</p></div>,
    <div className="replay-detail" key="prefix"><span className="eyebrow">Work already performed</span><h3>{event ? order(event.prefix) : 'No prefix was re-optimized'}</h3><p>{event ? 'These operations had already executed when the observation arrived. They are preserved; only the unexecuted suffix is eligible for DP re-optimization.' : 'Because no correction was triggered, no executed prefix needed to be isolated.'}</p></div>,
    <div className="replay-detail" key="dp"><span className="eyebrow">Constrained dynamic programming</span>{event ? <><h3>{event.changed ? 'The remaining join order changed.' : 'The remaining join order was retained.'}</h3><div className="replay-compare"><PlanLane label="Before correction" prefix={event.prefix} remaining={event.remainingBefore} tone="before" /><PlanLane label="After correction" prefix={event.prefix} remaining={event.remainingAfter} changed={event.changed} tone="after" /></div><p>DP recomputed the remaining connected order after updating observed statistics. Estimated total cost changed from <b>{fmt(event.estCostBefore)}</b> to <b>{fmt(event.estCostAfter)}</b> abstract units.</p></> : <><h3>No re-optimization was needed.</h3><div className="replay-compare"><PlanLane label="Initial plan" prefix={[]} remaining={initialPlan.order} tone="before" /><PlanLane label="Executed plan" prefix={[]} remaining={adaptive.order} tone="after" /></div><p>All observations remained within threshold, so there was no evidence to replace the chosen DP plan.</p></>}</div>,
    <div className="replay-detail" key="outcome"><span className="eyebrow">Execution outcome</span><h3>{changed ? 'Completed with a corrected plan.' : events.length ? 'Statistics corrected; join order retained.' : 'Completed with the original plan.'}</h3><div className="replay-outcome"><span>Final plan <b>{order(adaptive.order)}</b></span><span>Result <b>{fmt(adaptive.resultRows)} rows</b></span><span>Abstract cost <b>{fmt(baseline.totalCost)} → {fmt(adaptive.totalCost)}</b></span></div><p>The baseline and adaptive executions return {baseline.resultRows === adaptive.resultRows ? 'the same result rows' : 'different result rows'}. Cost is a model unit, not measured time.</p></div>
  ];
  const chooseEvent = index => { setEventIndex(index); setStage(4); };
  return <>
    <Button variant="secondary" className="replay-trigger" onClick={() => { setStage(0); setEventIndex(0); setOpen(true); }}>Explain this optimization <span aria-hidden="true">→</span></Button>
    <Modal open={open} onClose={() => setOpen(false)} title="Explainable optimization replay" footer={<><Button variant="ghost" onClick={() => setStage(s => Math.max(0, s - 1))} disabled={stage === 0}>Back</Button><Button onClick={() => stage === stages.length - 1 ? setOpen(false) : setStage(s => s + 1)}>{stage === stages.length - 1 ? 'Close replay' : 'Next step'}</Button></>}>
      <div className="replay-stepper" aria-label="Replay stages">{stages.map((name, index) => <button key={name} className={index === stage ? 'is-active' : index < stage ? 'is-done' : ''} onClick={() => setStage(index)} aria-current={index === stage ? 'step' : undefined}><span>{index + 1}</span>{name}</button>)}</div>
      {events.length > 1 && <div className="replay-events"><span>Replay correction</span>{events.map((e, index) => <button key={index} onClick={() => chooseEvent(index)} className={eventIndex === index ? 'is-active' : ''}>#{index + 1}{e.changed ? ' · plan changed' : ' · stats updated'}</button>)}</div>}
      {stepContent[stage]}
    </Modal>
  </>;
}
