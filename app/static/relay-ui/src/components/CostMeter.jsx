import React, { useEffect, useState } from 'react';
import { openIssue } from '../lib/bridge';
import { shortZone } from '../lib/clock';
import { liveCostHours } from '../lib/liveCost';


function money(value) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);
}

/**
 * Hours lead; dollars are a secondary translation at the team's own rate.
 * The basis line says exactly what is counted.
 */
export default function CostMeter({ cost, now, liveHours, onSaveRate, busy }) {
  const [rate, setRate] = useState(cost ? cost.rate : 50);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    if (cost) setRate(cost.rate);
  }, [cost]);

  const live = Boolean(cost && cost.waitingNow && cost.waitingNow.length);

  if (!cost) return null;
  const waiting = cost.waitingNow || [];
  const hours = Number.isFinite(liveHours) ? liveHours : liveCostHours(cost, now ? new Date(now) : new Date());

  async function save(e) {
    e.preventDefault();
    const next = Math.round(Number(draft));
    if (!Number.isFinite(next) || next < 1 || next > 1000) return;
    setEditing(false);
    setRate(next);
    if (onSaveRate) await onSaveRate(next);
  }

  return (
    <section className="cost" aria-label="Handoff cost">
      <p className="cost-kicker">
        Handoff cost{live ? <span className="cost-live">Live</span> : null}
      </p>
      <p className="cost-hours num">
        {hours.toFixed(1)}
        <span className="cost-unit"> h</span>
      </p>
      <p className="cost-what">
        waited on a sleeping city{cost.sinceLocal ? ` since ${cost.sinceLocal} ${shortZone(cost.sinceTz)}` : ''} · {cost.tickets} tickets
      </p>
      {cost.nightHours != null ? (
        <p className="cost-split num">
          {cost.nightHours.toFixed(1)} h overnight (Ghost Hours) + {Math.max(0, hours - cost.nightHours).toFixed(1)} h since {cost.untilLocal ? `${cost.untilLocal} ${shortZone(cost.sinceTz)}` : 'then'}
        </p>
      ) : null}
      <p className="cost-money num">
        ≈ {money(hours * rate)} at{' '}
        {editing ? (
          <form className="cost-rate-form" onSubmit={save}>
            $<input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} inputMode="numeric" aria-label="Blended hourly rate in US dollars" />/h
            <button type="submit" className="cost-rate-btn" disabled={Boolean(busy)}>Save</button>
          </form>
        ) : (
          <button
            type="button"
            className="cost-rate-btn"
            title="Your team's blended cost per hour. Click to change."
            onClick={() => {
              setDraft(String(rate));
              setEditing(true);
            }}
          >
            ${rate}/h
          </button>
        )}
      </p>
      {live ? (
        <p className="cost-running num">
          +{waiting.length} h every hour now ·{' '}
          {waiting.slice(0, 2).map((row, i) => (
            <React.Fragment key={row.key}>
              {i ? ', ' : ''}
              <button type="button" className="key-btn" onClick={() => openIssue(row.key)}>{row.key}</button>
            </React.Fragment>
          ))}{' '}
          waiting on {waiting[0].waitingOn}
        </p>
      ) : (
        <p className="cost-running is-calm">Meter paused — nothing waits on a sleeping city now.</p>
      )}
      <p className="cost-basis">
        Counts weekday hours a ticket waited while the city it needed was off shift. Same window as Ghost Hours. {cost.simulated ? 'Demo night.' : `From ${cost.scanned} Jira issues.`}
      </p>
    </section>
  );
}
