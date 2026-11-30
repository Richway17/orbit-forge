'use strict';

const { isInShift, shiftWindowAround, HOUR_MS } = require('../brief/shifts');

/**
 * The demo's Ghost Hours script. Demo tax stamps are written once a day and
 * describe the past few days; the replay needs *last night*. So for demo
 * tickets the night is re-staged against the real window every compile:
 * the same eight Lagos–SF tickets, at times relative to the working city's
 * shift. Works in both directions (SF asleep or Lagos asleep). Real projects
 * never use this file.
 */

const MIN = 60 * 1000;
const STEP = 5 * MIN;
const PEOPLE = {
  'Africa/Lagos': 'Tolu Adebayo',
  'America/Los_Angeles': 'Alex Chen',
};

function personFor(shift) {
  return PEOPLE[shift.timezone] || `${shift.name} teammate`;
}

/** W = the city working through the night, S = the city asleep. */
function script(W, S) {
  return {
    'blocker-certs': [{ who: 'W', at: ['start', -20], label: `Staging cert expired — need DNS access from ${S.name}`, waitingOn: 'S' }],
    'decision-theme': [
      { who: 'S', at: ['start', 50], label: 'Should the brief follow the Jira theme?', waitingOn: 'W' },
      { who: 'W', at: ['wStart', 25], label: 'Keep the dark brief — decision locked', waitingOn: null },
    ],
    'almost-progress': [
      { who: 'S', at: ['start', 150], label: 'Need the last two type sizes', waitingOn: 'W' },
    ],
    'decision-api': [{ who: 'W', at: ['wStart', 95], label: 'Staying on API v2 — decision locked', waitingOn: null }],
    'blocker-copy': [{ who: 'W', at: ['wEnd', -330], label: `Client copy still missing — ${S.name} to escalate`, waitingOn: 'S' }],
    'almost-queue': [{ who: 'W', at: ['wEnd', -150], label: 'Queue is wired. One test left', waitingOn: 'S' }],
    'almost-review': [
      { who: 'W', at: ['wEnd', -70], label: 'Moved to In Review', waitingOn: 'S', type: 'status', to: 'In Review' },
      { who: 'W', at: ['wEnd', -40], label: 'Ready to merge — do not restart', waitingOn: 'S' },
    ],
    'almost-auth': [{ who: 'W', at: ['wEnd', -15], label: 'Logic is in — need the copy', waitingOn: 'S' }],
  };
}

/** Worker shift start/end inside (or nearest to) the window. */
function workerBounds(worker, start, end) {
  const w = shiftWindowAround(worker, new Date(end.getTime() - MIN));
  const wStart = w.isActive ? w.currentStart : w.lastStart;
  const wEnd = w.isActive ? w.currentEnd : w.lastEnd;
  const clamp = (d) => new Date(Math.min(Math.max(d.getTime(), start.getTime()), end.getTime()));
  return { wStart: clamp(wStart), wEnd: clamp(wEnd) };
}

function waitRanges(events, sleeper, worker, start, end) {
  const ranges = [];
  let waitingOn = null;
  let cursor = null;
  const sorted = events.slice().sort((a, b) => new Date(a.at) - new Date(b.at));
  const flush = (to) => {
    if (!waitingOn || !cursor) return;
    const shift = waitingOn === 'S' ? sleeper : worker;
    for (let t = Math.max(cursor, start.getTime()); t < Math.min(to, end.getTime()); t += STEP) {
      if (isInShift(shift, new Date(t + STEP / 2))) continue;
      const last = ranges[ranges.length - 1];
      if (last && last.endMs === t && last.who === waitingOn) last.endMs = t + STEP;
      else ranges.push({ startMs: t, endMs: t + STEP, who: waitingOn, waitingOn: shift.name });
    }
  };
  for (const event of sorted) {
    const t = new Date(event.at).getTime();
    flush(t);
    waitingOn = event.waitingOnRole;
    cursor = t;
  }
  flush(end.getTime());
  return ranges.map((r) => ({
    start: new Date(r.startMs).toISOString(),
    end: new Date(r.endMs).toISOString(),
    hours: (r.endMs - r.startMs) / HOUR_MS,
    waitingOn: r.waitingOn,
  }));
}

/**
 * @returns {{ events: object[], waits: object[] } | null} for a demo slug.
 */
function demoNight(slug, { sleeper, worker, start, end }) {
  if (!sleeper || !worker) return null;
  const rows = script(worker, sleeper)[slug];
  if (!rows) return null;
  const bounds = { start, ...workerBounds(worker, start, end) };
  const events = rows.map((row) => {
    const [anchor, minutes] = row.at;
    const at = new Date(bounds[anchor].getTime() + minutes * MIN);
    const shift = row.who === 'W' ? worker : sleeper;
    return {
      at: at.toISOString(),
      type: row.type || 'comment',
      to: row.to || null,
      actor: personFor(shift),
      actorCity: shift.name,
      label: row.label,
      waitingOn: row.waitingOn ? (row.waitingOn === 'S' ? sleeper.name : worker.name) : null,
      waitingOnRole: row.waitingOn,
    };
  });
  const waits = waitRanges(events, sleeper, worker, start, end);
  return { events, waits };
}

module.exports = { demoNight };
