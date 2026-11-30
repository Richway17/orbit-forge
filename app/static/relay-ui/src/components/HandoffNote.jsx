import React, { useEffect, useState } from 'react';
import { askRovo } from '../lib/bridge';
import { formatStamp } from '../lib/clock';
import { withLiveCost } from '../lib/liveCost';

export default function HandoffNote({ handoff, guard, projectKey, busy, onPost, timeZone, embedded = false, liveHours }) {
  const [text, setText] = useState(handoff ? handoff.text : '');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (handoff) setText(handoff.text);
  }, [handoff && handoff.text]);

  useEffect(() => {
    if (Number.isFinite(liveHours)) setText((current) => withLiveCost(current, liveHours));
  }, [liveHours]);

  if (!handoff) return null;
  const keys = handoff.issueKeys || [];
  const posted = handoff.posted;
  const people = (guard && guard.people) || [];

  async function rovo() {
    const ok = await askRovo(`Draft my ${handoff.from} to ${handoff.to} handoff for ${projectKey || 'this project'}.`);
    setNote(ok ? 'Orbit is drafting in Rovo. Approve it there and Rovo posts it to the tickets.' : 'Rovo is not turned on for this site.');
  }

  return (
    <section className={`handoff${embedded ? ' is-embedded' : ''}`} aria-label="Handoff note">
      {embedded ? null : (
      <header className="handoff-head">
        <div>
          <p className="handoff-kicker">Handoff note</p>
          <h2 className="handoff-title">
            {handoff.from} → {handoff.to}
          </h2>
        </div>
        {posted && posted.postedTo && posted.postedTo.length ? (
          <span className="handoff-posted num">
            Posted to {posted.postedTo.join(', ')} · {formatStamp(posted.postedAt, timeZone)}
            {posted.via === 'rovo' ? ' by Rovo' : ''}
          </span>
        ) : null}
      </header>
      )}

      <div className="guard" aria-label="Don't wake them">
        <p className="guard-title">
          <span className={`guard-dot${guard && guard.holds ? ' is-hold' : ''}`} />
          Don’t wake them
        </p>
        <ul className="guard-list">
          {people.map((p) => (
            <li key={p.displayName} className={`guard-person is-${p.verdict}`}>
              <b>{p.displayName}</b>
              <span className="num">
                {p.verdict === 'hold'
                  ? `${p.city} ${p.local} · hold until ${p.wakesLocal}`
                  : p.verdict === 'ok'
                  ? `${p.city} ${p.local} · on shift`
                  : 'city unknown'}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <label className="sr-only" htmlFor="orbit-handoff-text">Handoff note</label>
      <textarea
        id="orbit-handoff-text"
        className="handoff-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={Math.min(10, Math.max(5, String(text).split('\n').length + 1))}
        spellCheck="true"
      />
      <div className="handoff-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={Boolean(busy) || !keys.length || !text.trim()}
          onClick={() => onPost && onPost(text, keys)}
        >
          {busy === 'post' ? 'Posting…' : `Post to ${keys.length} ticket${keys.length === 1 ? '' : 's'}`}
        </button>
        <button type="button" className="btn" onClick={rovo}>
          Draft with Rovo
        </button>
        <span className="handoff-keys num">{keys.join(' · ')}</span>
      </div>
      {note ? <p className="handoff-note">{note}</p> : null}
    </section>
  );
}
