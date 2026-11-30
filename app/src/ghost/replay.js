'use strict';

const { shiftWindowAround, formatClock, HOUR_MS } = require('../brief/shifts');
const { eventsForIssue, isDoneStatus } = require('../tax/compute');
const { shiftForZone, snippet } = require('../tax/infer');
const { adfToText } = require('../brief/decisions');
const { demoNight } = require('./demoNight');

/**
 * Ghost Hours: everything that happened on the board while the incoming city
 * slept, as a replayable timeline. Built from the same events the tax engine
 * reads (Orbit demo stamps, or real comments and changelog), so the replay and
 * the hours on the receipt never disagree.
 */

const MAX_EVENTS = 40;
const MAX_LANES = 7;

function sleepWindow(incoming, now) {
  const w = shiftWindowAround(incoming, now);
  const start = w.lastEnd;
  let end = w.isActive ? w.currentStart : now;
  if (!end || end <= start) end = now;
  return { start, end };
}

function dayLabel(date, timeZone) {
  return new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short' }).format(date);
}

function kindOf(event) {
  if (event.waitingOn) return 'handoff';
  if (event.type === 'status' && isDoneStatus(event.to)) return 'done';
  if (event.type === 'status') return 'status';
  if (event.type === 'created') return 'created';
  if (event.type === 'assign') return 'assign';
  return 'comment';
}

function clipSlices(slices, start, end) {
  const out = [];
  for (const slice of slices || []) {
    const s = Math.max(new Date(slice.start).getTime(), start.getTime());
    const e = Math.min(new Date(slice.end).getTime(), end.getTime());
    if (e <= s) continue;
    const prev = out[out.length - 1];
    if (prev && prev.waitingOn === slice.waitingOn && Math.abs(new Date(prev.end).getTime() - s) <= 1000) {
      prev.end = new Date(e).toISOString();
      prev.hours += (e - s) / HOUR_MS;
    } else {
      out.push({ start: new Date(s).toISOString(), end: new Date(e).toISOString(), hours: (e - s) / HOUR_MS, waitingOn: slice.waitingOn });
    }
  }
  return out;
}

function labelFor(event, issue, comments) {
  if (event.label && event.label !== event.type) return snippet(event.label);
  if (event.type === 'comment') {
    const at = new Date(event.at).getTime();
    const match = (comments || []).find((c) => c && Math.abs(new Date(c.created).getTime() - at) < 1000);
    if (match) return snippet(typeof match.body === 'string' ? match.body : adfToText(match.body));
    return 'Commented';
  }
  if (event.type === 'status') return `Moved to ${event.to || 'a new status'}`;
  if (event.type === 'created') return 'Ticket created';
  return snippet(issue.summary || '');
}

const DAY_MS = 24 * HOUR_MS;
const MIN_EVENTS = 3;
const LOOKBACK_NIGHTS = 3;

/**
 * The latest night with something worth replaying. A quiet night (or a
 * weekend) steps back a day at a time, up to three nights, and says so.
 */
function buildGhostHours(opts = {}) {
  if (!opts.incoming || !opts.incoming.timezone) return null;
  const base = sleepWindow(opts.incoming, opts.now || new Date());
  let best = null;
  for (let k = 0; k < LOOKBACK_NIGHTS; k += 1) {
    const start = new Date(base.start.getTime() - k * DAY_MS);
    const end = k === 0 ? base.end : new Date(start.getTime() + nightLength(opts.incoming));
    const night = buildNight({ ...opts, start, end });
    night.window.nightsAgo = k;
    if (night.totals.events >= MIN_EVENTS) return night;
    if (!best || night.totals.events > best.totals.events) best = night;
  }
  return best;
}

function nightLength(shift) {
  const [sh, sm] = String(shift.start || '09:00').split(':').map(Number);
  const [eh, em] = String(shift.end || '18:00').split(':').map(Number);
  let on = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
  if (on <= 0) on += 24 * 60;
  return (24 * 60 - on) * 60 * 1000;
}

function buildNight({ issues = [], commentsByIssue = {}, histories = {}, tax, shifts, incoming, outgoing, start, end } = {}) {
  const taxByKey = new Map(((tax && tax.tickets) || []).map((t) => [t.key, t]));
  const events = [];
  const lanes = [];

  for (const issue of issues) {
    if (!issue || !issue.key) continue;
    const comments = commentsByIssue[issue.key] || issue.comments || [];
    const history = histories[issue.key] || issue.taxHistory || null;
    const staged = history && history.source === 'demo' && history.slug
      ? demoNight(history.slug, { sleeper: incoming, worker: outgoing, start, end })
      : null;
    if (history && history.source === 'demo' && !staged) continue;
    const all = staged ? staged.events : eventsForIssue(issue, comments, history, shifts);
    const inWindow = all.filter((event) => {
      const t = new Date(event.at).getTime();
      return t >= start.getTime() && t <= end.getTime();
    });
    const ticket = taxByKey.get(issue.key);
    const waits = staged ? staged.waits : clipSlices(ticket && ticket.slices, start, end);
    if (!inWindow.length && !waits.length) continue;
    for (const event of inWindow) {
      const zone = event.actorZone || event.actorTz;
      const city = event.actorCity || (shiftForZone(shifts, zone, new Date(event.at)) || {}).name || null;
      events.push({
        at: new Date(event.at).toISOString(),
        key: issue.key,
        summary: issue.summary || '',
        actor: event.actor || null,
        city,
        kind: kindOf(event),
        label: labelFor(event, issue, comments),
        waitingOn: event.waitingOn || null,
      });
    }
    let openOn = null;
    let blockedAt = null;
    if (staged) {
      const last = staged.events[staged.events.length - 1];
      openOn = last && last.waitingOn ? last.waitingOn : null;
      const firstWait = staged.events.find((e) => e.waitingOn);
      blockedAt = firstWait ? firstWait.at : null;
    } else if (ticket && !isDoneStatus(issue.status)) {
      const evs = ticket.events || [];
      const last = evs[evs.length - 1];
      openOn = last && last.waitingOn ? ticket.waitingOn || null : null;
    }
    lanes.push({
      key: issue.key,
      summary: issue.summary || '',
      openOn,
      blockedAt,
      waits,
      waitedHours: Math.round(waits.reduce((sum, w) => sum + w.hours, 0) * 10) / 10,
      eventCount: inWindow.length,
    });
  }

  events.sort((a, b) => new Date(a.at) - new Date(b.at));
  lanes.sort((a, b) => b.waitedHours - a.waitedHours || b.eventCount - a.eventCount);
  const shownLanes = lanes.slice(0, MAX_LANES);
  const laneKeys = new Set(shownLanes.map((lane) => lane.key));
  const trimmed = events.filter((event) => laneKeys.has(event.key)).slice(-MAX_EVENTS);
  const waitedHours = Math.round(shownLanes.reduce((sum, lane) => sum + lane.waits.reduce((s, w) => s + w.hours, 0), 0) * 10) / 10;

  return {
    window: {
      start: start.toISOString(),
      end: end.toISOString(),
      hours: Math.round(((end - start) / HOUR_MS) * 10) / 10,
      sleeper: incoming.name,
      sleeperTz: incoming.timezone,
      startLocal: formatClock(start, incoming.timezone),
      dayLabel: dayLabel(end, incoming.timezone),
      endLocal: formatClock(end, incoming.timezone),
      worker: outgoing ? outgoing.name : null,
      workerTz: outgoing ? outgoing.timezone : null,
    },
    events: trimmed,
    lanes: shownLanes,
    totals: {
      events: trimmed.length,
      tickets: shownLanes.length,
      handoffs: trimmed.filter((event) => event.kind === 'handoff').length,
      waitedHours,
    },
    simulated: Boolean(tax && tax.simulated),
  };
}

module.exports = { buildGhostHours, sleepWindow, clipSlices };
