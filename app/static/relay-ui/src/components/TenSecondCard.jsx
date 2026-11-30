import { shortZone, formatLocalClock } from '../lib/clock';
import React, { useState } from 'react';
import { openIssue } from '../lib/bridge';

function first(name) {
  return String(name || '').split(' ')[0];
}

function rowsFor(brief) {
  const rows = [];
  const finish = (brief.finishThese || [])[0];
  const lanes = new Map(((brief.ghostHours && brief.ghostHours.lanes) || []).map((l) => [l.key, l.waitedHours]));
  const blocker = (brief.agedBlockers || []).slice().sort((a, b) => (lanes.get(b.key) || 0) - (lanes.get(a.key) || 0))[0];
  const tz = brief.incomingShift && brief.incomingShift.timezone;
  if (blocker) {
    const since = blocker.sinceLabel || (blocker.blockedSince ? `since ${formatLocalClock(new Date(blocker.blockedSince), tz, false)} ${shortZone(tz)}` : null);
    rows.push({ tag: 'Unblock', key: blocker.key, text: blocker.summary, meta: blocker.ageLabel, sub: since, danger: true });
  }
  const items = (brief.routing && brief.routing.items) || [];
  const ask = items.find((row) => blocker && row.key === blocker.key && row.suggestion) || items.find((row) => row.key && row.suggestion);
  if (ask) {
    const guard = ((brief.wakeGuard && brief.wakeGuard.people) || []).find((p) => p.displayName === ask.suggestion.displayName);
    const cityTz = guard && [brief.incomingShift, brief.outgoingShift].find((s) => s && s.name === guard.city);
    const meta = guard && guard.verdict === 'hold'
      ? `off shift · back ${guard.wakesLocal}${cityTz ? ` ${shortZone(cityTz.timezone)}` : ''}`
      : 'on shift';
    rows.push({ tag: 'Ask', key: ask.key, text: ask.suggestion.displayName, meta });
  }
  if (finish) rows.push({ tag: 'Finish', key: finish.key, text: finish.summary });
  const lock = (brief.doNotReopen || [])[0];
  if (lock) rows.push({ tag: 'Leave closed', key: lock.issueKey || lock.key, text: lock.summary });
  return rows;
}

export default function TenSecondCard({ brief, liveHours }) {
  const [copied, setCopied] = useState(false);
  if (!brief || !brief.outgoingShift) return null;
  const rows = rowsFor(brief);
  if (!rows.length) return null;
  const cost = brief.handoffCost;
  const score = brief.handoffScore;
  const route = `${brief.outgoingShift.name} → ${brief.incomingShift ? brief.incomingShift.name : ''}`;

  async function copy() {
    const text = [route, ...rows.map((r) => `${r.tag}: ${r.key} ${r.text}${r.meta ? ` (${r.meta}${r.sub ? `, ${r.sub}` : ''})` : ''}`)].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="tensec" aria-label="10-second handoff">
      <header className="tensec-head">
        <p className="tensec-kicker">10-second handoff</p>
        <span className="tensec-route">{route}</span>
        <button type="button" className="tensec-copy" onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </header>
      <ol className="tensec-rows">
        {rows.map((row) => (
          <li key={row.tag} className="tensec-row">
            <span className={`tensec-tag${row.danger ? ' is-danger' : ''}`}>{row.tag}</span>
            <button type="button" className="tensec-key" onClick={() => openIssue(row.key)}>
              {row.key}
            </button>
            <span className="tensec-text">{row.text}</span>
            {row.meta ? (
              <span className={`tensec-meta num${row.danger ? ' is-danger' : ''}`} title={row.sub || undefined}>
                {row.meta}
                {row.sub ? <small className="tensec-sub">{row.sub}</small> : null}
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      <footer className="tensec-foot num">
        {cost ? <span>{(Number.isFinite(liveHours) ? liveHours : cost.hours).toFixed(1)} h waited{cost.sinceLocal ? ` since ${cost.sinceLocal} ${shortZone(cost.sinceTz)}` : ''}</span> : null}
        {score ? <span>Handoff score {score.score}</span> : null}
      </footer>
    </section>
  );
}
