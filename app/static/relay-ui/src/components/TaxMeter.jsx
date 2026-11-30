import React, { useState } from 'react';
import { openIssue } from '../lib/bridge';
import { liveOverlap } from '../lib/overlap';

const WIDTH = 1000;
const LAGOS = { start: 8, end: 17 };
const SF = [
  { start: 17, end: 24 },
  { start: 0, end: 2 },
];

function hoursToX(hours) {
  return (hours / 24) * WIDTH;
}

function ShiftWindows() {
  return (
    <>
      <rect x={hoursToX(LAGOS.start)} y="5" width={hoursToX(LAGOS.end) - hoursToX(LAGOS.start)} height="6" rx="2" fill="#3A3D46" />
      {SF.map((seg) => (
        <rect
          key={seg.start}
          x={hoursToX(seg.start)}
          y="5"
          width={hoursToX(seg.end) - hoursToX(seg.start)}
          height="6"
          rx="2"
          fill="#3A3D46"
        />
      ))}
    </>
  );
}

function DayBand({ day }) {
  const recency = typeof day.recency === 'number' ? day.recency : 1;
  const opacity = (0.28 + 0.55 * recency).toFixed(2);
  return (
    <div className="tax-day">
      <div className="tax-day-label">{day.label}</div>
      <svg className="tax-band" viewBox={`0 0 ${WIDTH} 16`} preserveAspectRatio="none" role="img" aria-label={`${day.label} time-zone tax`}>
        <rect x="0" y="6" width={WIDTH} height="4" rx="2" fill="#22242A" />
        <ShiftWindows />
        {(day.tax || []).map((slice, index) => (
          <rect
            key={`${day.date}-${index}`}
            x={hoursToX(slice.startUtc)}
            y="4"
            width={Math.max(2, hoursToX(slice.endUtc) - hoursToX(slice.startUtc))}
            height="8"
            rx="2"
            fill="#F6465D"
            fillOpacity={opacity}
          />
        ))}
        {(day.events || []).map((event, index) => (
          <line
            key={`${day.date}-e-${index}`}
            x1={hoursToX(event.utcHours)}
            x2={hoursToX(event.utcHours)}
            y1="1"
            y2="15"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            strokeOpacity={opacity}
          />
        ))}
      </svg>
    </div>
  );
}

function weekly(ticket) {
  return typeof ticket.hoursThisWeek === 'number' ? ticket.hoursThisWeek : ticket.hours || 0;
}

function fmt(hours) {
  return (Math.round((Number(hours) || 0) * 10) / 10).toFixed(1);
}

function TicketRow({ ticket, now }) {
  const unblock = ticket.unblockedBy;
  const overlap = liveOverlap(ticket.overlap, now);
  return (
    <li className="tax-item">
      <div className="tax-item-head">
        <button type="button" className="key-btn" onClick={() => openIssue(ticket.key)}>
          {ticket.key}
        </button>
        <div className="tax-item-summary">{ticket.summary}</div>
        <div className="tax-item-hours">
          <span className="num">{fmt(weekly(ticket))}</span> h this week
          {ticket.waitingOn ? <span className="tax-waiting">Waiting on {ticket.waitingOn}</span> : null}
        </div>
      </div>
      {overlap ? (
        <p className={`tax-overlap is-${overlap.state}`}>{overlap.copy}</p>
      ) : unblock ? (
        <p className="tax-unblock">
          Could have been unblocked by {unblock.displayName} (
          <span className={unblock.awake ? 'is-awake' : 'is-asleep'}>{unblock.status}</span>)
        </p>
      ) : null}
      <div className="tax-days">
        {(ticket.days || []).slice(-2).map((day) => (
          <DayBand key={day.date} day={day} />
        ))}
      </div>
    </li>
  );
}

/**
 * The Full brief's weekly card: one total (the sum of the rows below), the
 * hours saved by overnight answers, and same-night near-misses. Laid out like
 * Tonight's cost card.
 */
export default function TaxMeter({ tax, receipt, now }) {
  const [expanded, setExpanded] = useState(false);
  if (!tax) return null;
  const tickets = (tax.tickets || []).filter((t) => weekly(t) > 0);
  const visible = expanded ? tickets : tickets.slice(0, 3);
  const hidden = Math.max(0, tickets.length - 3);
  const lost = typeof tax.weekHours === 'number' ? tax.weekHours : receipt ? receipt.hoursLost : 0;
  const saved = receipt ? receipt.hoursSaved : 0;
  const misses = (receipt && receipt.nearMisses) || [];
  const label = (tax.week && tax.week.label) || (receipt && receipt.weekLabel) || '';

  return (
    <section className="tax-card week" aria-label="This week's time-zone tax">
      <p className="cost-kicker">This week{label ? <span className="week-label">{label}</span> : null}</p>
      <div className="week-figures">
        <div>
          <p className="cost-hours num">{fmt(lost)}<span className="cost-unit"> h</span></p>
          <p className="cost-what">lost to the time-zone gap · {tickets.length} ticket{tickets.length === 1 ? '' : 's'}</p>
        </div>
        <div>
          <p className="cost-hours num is-saved">{saved}<span className="cost-unit"> h</span></p>
          <p className="cost-what">saved by overnight answers</p>
        </div>
      </div>
      {misses.length ? (
        <ul className="week-misses">
          {misses.map((row) => (
            <li key={row.key}>
              <span className="week-miss-tag">Near-miss</span>
              <button type="button" className="tensec-key" onClick={() => openIssue(row.key)}>{row.key}</button>
              <span>{row.copy}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {visible.length ? (
        <ul className="tax-list">
          {visible.map((ticket) => (
            <TicketRow ticket={ticket} now={now} key={ticket.key} />
          ))}
        </ul>
      ) : (
        <p className="tax-sub">No ticket waited on a sleeping city this week.</p>
      )}
      {hidden > 0 ? (
        <button type="button" className="btn tax-toggle" onClick={() => setExpanded((value) => !value)}>
          {expanded ? 'Show top 3' : `Show all ${tickets.length}`}
        </button>
      ) : null}
      <p className="cost-basis">
        Weekday hours a ticket waited while the city it needed was off shift, from Monday 00:00 WAT to now. Rows add up to the total. Bars show yesterday and today, by Lagos day.
        {tax.disclaimer ? ` ${tax.disclaimer}` : ''}
      </p>
    </section>
  );
}

export function TicketTax({ ticket, disclaimer, now }) {
  if (!ticket) return null;
  const unblock = ticket.unblockedBy;
  const overlap = liveOverlap(ticket.overlap, now);
  return (
    <div className="tax-ticket">
      <div className="tax-item-hours">
        <span className="num">{ticket.hours}</span> h lost to the time-zone gap
        {ticket.waitingOn ? <span className="tax-waiting">Waiting on {ticket.waitingOn}</span> : null}
      </div>
      {overlap ? (
        <p className={`tax-overlap is-${overlap.state}`}>{overlap.copy}</p>
      ) : unblock ? (
        <p className="tax-unblock">
          Could have been unblocked by {unblock.displayName} (
          <span className={unblock.awake ? 'is-awake' : 'is-asleep'}>{unblock.status}</span>)
        </p>
      ) : null}
      <div className="tax-days">
        {(ticket.days || []).map((day) => (
          <DayBand key={day.date} day={day} />
        ))}
      </div>
      {disclaimer && ticket.source === 'demo' ? <p className="tax-disclaimer">{disclaimer}</p> : null}
    </div>
  );
}
