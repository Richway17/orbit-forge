import React, { useEffect, useMemo, useRef, useState } from 'react';
import { openIssue, askRovo } from '../lib/bridge';
import { formatLocalClock, shortZone } from '../lib/clock';

const PLAY_MS = 9000;
const KIND_LABEL = {
  handoff: 'Handed over',
  comment: 'Comment',
  status: 'Status',
  done: 'Done',
  created: 'Created',
  assign: 'Assigned',
};

function hoursUpTo(waits, t) {
  let sum = 0;
  for (const w of waits || []) {
    const s = new Date(w.start).getTime();
    const e = Math.min(new Date(w.end).getTime(), t);
    if (e > s) sum += (e - s) / 3600000;
  }
  return sum;
}

function ticks(start, end, timeZone) {
  const out = [];
  const step = 3 * 3600000;
  const first = Math.ceil(start / 3600000) * 3600000;
  for (let t = first; t <= end; t += 3600000) {
    const hour = Number(formatLocalClock(new Date(t), timeZone, false).slice(0, 2));
    if (hour % 3 === 0) out.push(t);
  }
  return out.length > 7 ? out.filter((_, i) => i % 2 === 0) : out.length ? out : [start, start + step];
}

function KeyedText({ text, keys }) {
  if (!text) return null;
  const set = new Set(keys || []);
  const parts = String(text).split(/(\b[A-Z][A-Z0-9]{1,9}-\d+\b)/g);
  return parts.map((part, i) =>
    set.has(part) || /^[A-Z][A-Z0-9]{1,9}-\d+$/.test(part) ? (
      <button key={i} type="button" className="ghost-key" onClick={() => openIssue(part)}>
        {part}
      </button>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );
}

export default function GhostHours({ ghost, projectKey, initialPosition = 1, onSeed, busy }) {
  const [pos, setPos] = useState(initialPosition);
  const [playing, setPlaying] = useState(false);
  const [rovoNote, setRovoNote] = useState('');
  const raf = useRef(0);

  const win = ghost && ghost.window;
  const start = win ? new Date(win.start).getTime() : 0;
  const end = win ? new Date(win.end).getTime() : 1;
  const span = Math.max(1, end - start);
  const at = start + pos * span;
  const tz = (win && win.sleeperTz) || 'UTC';
  const workerTz = (win && win.workerTz) || null;

  useEffect(() => {
    if (!playing) return undefined;
    const from = pos >= 0.999 ? 0 : pos;
    const t0 = performance.now() - from * PLAY_MS;
    const step = (now) => {
      const next = Math.min(1, (now - t0) / PLAY_MS);
      setPos(next);
      if (next < 1) raf.current = requestAnimationFrame(step);
      else setPlaying(false);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const axis = useMemo(() => (win ? ticks(start, end, tz) : []), [win, start, end, tz]);

  const lanes = (ghost && ghost.lanes) || [];
  if (!ghost || !win || (!lanes.length && !(ghost.events || []).length)) {
    return (
      <section className="ghost ghost-empty" aria-label="Ghost Hours replay">
        <p className="ghost-kicker">Ghost Hours</p>
        <h2 className="ghost-title">{win ? `Quiet night while ${win.sleeper} slept` : 'No night to replay yet'}</h2>
        <p className="ghost-empty-copy">
          Nothing moved on this board overnight, so there is no next move to write. Load the Lagos–San Francisco demo to see a full night replayed, or come back after a real handoff.
        </p>
        {onSeed ? (
          <button type="button" className="btn btn-primary" onClick={onSeed} disabled={Boolean(busy)}>
            {busy === 'seed' ? 'Loading demo…' : 'Load Lagos–SF demo'}
          </button>
        ) : null}
      </section>
    );
  }
  const events = ghost.events || [];
  const seen = events.filter((e) => new Date(e.at).getTime() <= at);
  const feed = seen.slice(-3).reverse();
  const waited = lanes.reduce((sum, lane) => sum + hoursUpTo(lane.waits, at), 0);
  const handoffs = seen.filter((e) => e.kind === 'handoff').length;
  const other = [...new Set(lanes.flatMap((l) => (l.waits || []).map((w) => w.waitingOn)))].find((c) => c && c !== win.sleeper) || null;
  const atEnd = pos >= 0.999;
  const move = ghost.nextMove;
  const pct = (iso) => `${(((new Date(iso).getTime() - start) / span) * 100).toFixed(3)}%`;
  const short = shortZone(tz);

  async function rovoRewrite() {
    const ok = await askRovo(
      `Replay Ghost Hours for ${projectKey || 'this project'} and write my next move, then save it to the replay.`,
    );
    setRovoNote(ok ? 'Orbit is writing it in Rovo. It lands here when saved.' : 'Rovo is not turned on for this site.');
  }

  return (
    <section className="ghost" aria-label="Ghost Hours replay">
      <header className="ghost-head">
        <div>
          <p className="ghost-kicker">Ghost Hours</p>
          <h2 className="ghost-title">While {win.sleeper} slept</h2>
          <p className="ghost-sub num">
            {win.dayLabel ? `${win.nightsAgo ? 'Last busy night · ' : ''}${win.dayLabel} · ` : ''}
            {win.startLocal}–{win.endLocal} {short}
          </p>
        </div>
        <div className="ghost-clock" aria-live="off">
          <span className="ghost-clock-time num">{formatLocalClock(new Date(at), tz, false)}</span>
          <span className="ghost-clock-zone">
            {short}
            {workerTz ? (
              <>
                {' · '}
                <span className="num">{formatLocalClock(new Date(at), workerTz, false)}</span> {shortZone(workerTz)}
              </>
            ) : null}
          </span>
        </div>
      </header>

      <div className="ghost-stats num">
        <span><b>{seen.length}</b> events</span>
        <span><b>{handoffs}</b> handoffs</span>
        <span className="is-lost"><b>{waited.toFixed(1)} h</b> waited overnight</span>
        <span className="ghost-legend" aria-hidden="true">
          <i className="lg-bar" />waiting on {win.sleeper}
          {other ? (
            <>
              <i className="lg-bar is-other" />waiting on {other}
            </>
          ) : null}
          <i className="lg-dot is-handoff" />handed over
          <i className="lg-dot" />comment
        </span>
      </div>

      <div className="ghost-board">
        {lanes.map((lane) => (
          <div className="ghost-lane" key={lane.key}>
            <button type="button" className="ghost-lane-key" onClick={() => openIssue(lane.key)} title={lane.summary}>
              {lane.key}
            </button>
            <div className="ghost-track">
              {(lane.waits || []).map((w) => (
                <span
                  key={w.start}
                  className={`ghost-wait${w.waitingOn && w.waitingOn !== win.sleeper ? ' is-other' : ''}`}
                  title={`${lane.key} · ${w.hours.toFixed(1)} h waiting on ${w.waitingOn || win.sleeper}`}
                  style={{ left: pct(w.start), width: `calc(${pct(w.end)} - ${pct(w.start)})` }}
                />
              ))}
              {events
                .filter((e) => e.key === lane.key)
                .map((e) => (
                  <span
                    key={`${e.at}-${e.kind}`}
                    className={`ghost-dot is-${e.kind}${new Date(e.at).getTime() <= at ? ' is-seen' : ''}`}
                    style={{ left: pct(e.at) }}
                    title={`${formatLocalClock(new Date(e.at), tz, false)} ${short} · ${e.label}`}
                  />
                ))}
            </div>
          </div>
        ))}
        <div className="ghost-axis">
          <span />
          <div className="ghost-axis-track">
            {axis.map((t) => (
              <span key={t} className="num" style={{ left: `${((t - start) / span) * 100}%` }}>
                {formatLocalClock(new Date(t), tz, false)}
              </span>
            ))}
          </div>
        </div>
        <div className="ghost-overlay" aria-hidden="true">
          <span />
          <div className="ghost-overlay-track">
            <span className="ghost-future" style={{ left: `${pos * 100}%` }} />
            <span className="ghost-playhead" style={{ left: `${pos * 100}%` }} />
          </div>
        </div>
      </div>

      <div className="ghost-controls">
        <button type="button" className="btn ghost-play" onClick={() => setPlaying((p) => !p)}>
          {playing ? 'Pause' : atEnd ? 'Replay the night' : 'Play'}
        </button>
        <input
          className="ghost-range"
          type="range"
          min="0"
          max="1000"
          value={Math.round(pos * 1000)}
          aria-label="Scrub through the night"
          onChange={(e) => {
            setPlaying(false);
            setPos(Number(e.target.value) / 1000);
          }}
          style={{ '--fill': `${pos * 100}%` }}
        />
      </div>

      <ol className="ghost-feed">
        {feed.length ? (
          feed.map((e) => (
            <li key={`${e.at}-${e.key}-${e.kind}`} className="ghost-event">
              <span className="ghost-event-time num">{formatLocalClock(new Date(e.at), tz, false)}</span>
              <span className={`ghost-event-kind is-${e.kind}`}>{KIND_LABEL[e.kind] || 'Update'}</span>
              <button type="button" className="ghost-key" onClick={() => openIssue(e.key)}>
                {e.key}
              </button>
              <span className="ghost-event-label">
                {e.actor ? <b>{e.actor.split(' ')[0]}: </b> : null}
                {e.label}
              </span>
            </li>
          ))
        ) : (
          <li className="ghost-event is-quiet">Nothing yet. Scrub forward.</li>
        )}
      </ol>

      <div className={`ghost-move${atEnd ? ' is-live' : ''}`}>
        {atEnd && move ? (
          <>
            <div className="ghost-move-head">
              <p className="ghost-kicker">Your next move</p>
              <span className={`ghost-badge${move.source === 'rovo' ? ' is-rovo' : ''}`}>
                {move.source === 'rovo' ? 'Written by Rovo' : 'Orbit draft'}
              </span>
            </div>
            <p className="ghost-move-text">
              <KeyedText text={move.text} keys={move.keys} />
            </p>
            <div className="ghost-move-actions">
              {(move.keys || []).length ? (
              <button type="button" className="btn" onClick={rovoRewrite}>
                {move.source === 'rovo' ? 'Rewrite with Rovo' : 'Have Rovo write it'}
              </button>
              ) : null}
              {rovoNote ? <span className="ghost-move-note">{rovoNote}</span> : null}
            </div>
          </>
        ) : (
          <p className="ghost-move-wait">
            Scrub to <span className="num">{win.endLocal}</span> {short} for your next move.
          </p>
        )}
      </div>
      {ghost.simulated ? <p className="ghost-note">Demo night reconstructed from Orbit stamps on each ticket.</p> : null}
    </section>
  );
}
