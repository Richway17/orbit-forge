'use strict';

const { HOUR_MS, isInShift, zonedParts } = require('../brief/shifts');

/**
 * Live handoff cost. Waiting hours come from the tax engine (only the waiting
 * city's off-shift weekday hours), priced at a blended hourly rate the team
 * sets. Tickets still waiting on a sleeping city keep the meter running.
 */

const COST_SETTINGS_KEY = 'settings:cost';
const DEFAULT_RATE = 50;
const MIN_RATE = 1;
const MAX_RATE = 1000;
const LIVE_TOLERANCE_MS = 2 * 60 * 1000;

function normalizeRate(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < MIN_RATE || n > MAX_RATE) return null;
  return n;
}

function waitingRun(slices) {
  const list = slices || [];
  if (!list.length) return null;
  let since = new Date(list[list.length - 1].start).getTime();
  for (let i = list.length - 2; i >= 0; i -= 1) {
    const end = new Date(list[i].end).getTime();
    if (Math.abs(end - since) > 1000) break;
    since = new Date(list[i].start).getTime();
  }
  return since;
}

/** Compact per-ticket wait state, captured at compile time while slices still exist. */
function captureWaits(tax) {
  const out = [];
  for (const ticket of (tax && tax.tickets) || []) {
    const slices = ticket.slices || [];
    const last = slices[slices.length - 1];
    if (!last) continue;
    out.push({
      key: ticket.key,
      summary: ticket.summary,
      waitingOn: last.waitingOn,
      waitingOnId: last.waitingOnId || null,
      lastEnd: last.end,
      since: new Date(waitingRun(slices)).toISOString(),
    });
  }
  return out;
}

const MAX_EXTRAPOLATE_MS = 12 * HOUR_MS;

/**
 * @param waits      captureWaits(tax) from compile time
 * @param compiledAt when those waits were measured
 * @param asleep     (waitingOnId|name) => boolean, is that city off shift now
 */
function liveHandoffCost({ tax, waits = [], compiledAt, asleep = () => false, issuesScanned = 0, rate = DEFAULT_RATE, now = new Date() } = {}) {
  const at = now instanceof Date ? now : new Date(now);
  const compiled = compiledAt ? new Date(compiledAt) : at;
  const tickets = (tax && tax.tickets) || [];
  const base = Number(tax && tax.totalHours) || tickets.reduce((sum, t) => sum + (Number(t.hours) || 0), 0);
  const gapMs = Math.min(MAX_EXTRAPOLATE_MS, Math.max(0, at - compiled));
  const waitingNow = [];
  for (const w of waits) {
    if (Math.abs(new Date(w.lastEnd).getTime() - compiled.getTime()) > LIVE_TOLERANCE_MS) continue;
    if (!asleep(w.waitingOnId || w.waitingOn)) continue;
    waitingNow.push({
      key: w.key,
      summary: w.summary,
      waitingOn: w.waitingOn,
      since: w.since,
      hours: Math.round(((at - new Date(w.since)) / HOUR_MS) * 10) / 10,
    });
  }
  const hours = Math.round((base + (gapMs / HOUR_MS) * waitingNow.length) * 10) / 10;
  const priced = normalizeRate(rate) || DEFAULT_RATE;
  return {
    hours,
    rate: priced,
    currency: 'USD',
    amount: Math.round(hours * priced),
    perHour: waitingNow.length * priced,
    waitingNow,
    tickets: tickets.filter((t) => t.hours > 0).length,
    scanned: issuesScanned,
    computedAt: at.toISOString(),
    simulated: Boolean(tax && tax.simulated),
    basis: tax && tax.simulated ? 'Orbit demo stamps' : 'Jira comments, status changes and assignee time zones',
  };
}

const SAMPLE_MS = 5 * 60 * 1000;

/** Weekday off-shift hours of a city between two instants (the tax definition). */
function offShiftHours(shift, from, to) {
  let ms = 0;
  for (let t = from.getTime(); t < to.getTime(); t += SAMPLE_MS) {
    const mid = new Date(Math.min(t + SAMPLE_MS / 2, to.getTime()));
    if (['Sat', 'Sun'].includes(zonedParts(mid, shift.timezone).weekday)) continue;
    if (isInShift(shift, mid)) continue;
    ms += Math.min(SAMPLE_MS, to.getTime() - t);
  }
  return ms / HOUR_MS;
}

/** Next moment a city is on shift on a weekday (when its waiting stops counting). */
function nextOnShift(shift, from) {
  for (let t = from.getTime(); t < from.getTime() + 4 * 24 * HOUR_MS; t += SAMPLE_MS) {
    const at = new Date(t);
    if (!['Sat', 'Sun'].includes(zonedParts(at, shift.timezone).weekday) && isInShift(shift, at)) return at;
  }
  return null;
}

/**
 * The Tonight cost, from the same source as Ghost Hours: last night's waits
 * per ticket, plus any ticket still waiting on a city that is asleep right
 * now (counted from the end of the replay to now). One number, one window.
 */
function nightHandoffCost({ ghost, shifts = [], rate = DEFAULT_RATE, now = new Date(), issuesScanned = 0 } = {}) {
  const at = now instanceof Date ? now : new Date(now);
  const byName = new Map(shifts.map((s) => [s.name, s]));
  const end = new Date(ghost.window.end);
  let base = 0;
  let tail = 0;
  let tickets = 0;
  const waitingNow = [];
  for (const lane of ghost.lanes || []) {
    const night = (lane.waits || []).reduce((s, w) => s + w.hours, 0);
    base += night;
    let extra = 0;
    const shift = lane.openOn ? byName.get(lane.openOn) : null;
    if (shift && at > end) extra = offShiftHours(shift, end, at);
    tail += extra;
    if (night > 0 || extra > 0) tickets += 1;
    const asleepNow = shift && !isInShift(shift, at) ? true : shift && ['Sat', 'Sun'].includes(zonedParts(at, shift.timezone).weekday);
    if (shift && asleepNow) {
      const until = nextOnShift(shift, at);
      waitingNow.push({ key: lane.key, summary: lane.summary, waitingOn: shift.name, hours: Math.round((night + extra) * 10) / 10, until: until ? until.toISOString() : null });
    }
  }
  const hours = Math.round((base + tail) * 10) / 10;
  const priced = normalizeRate(rate) || DEFAULT_RATE;
  return {
    hours,
    nightHours: Math.round(base * 10) / 10,
    rate: priced,
    currency: 'USD',
    amount: Math.round(hours * priced),
    perHour: waitingNow.length * priced,
    waitingNow,
    tickets,
    scanned: issuesScanned,
    computedAt: at.toISOString(),
    since: ghost.window.start,
    sinceLocal: ghost.window.startLocal,
    sinceTz: ghost.window.sleeperTz,
    untilLocal: ghost.window.endLocal,
    simulated: Boolean(ghost.simulated),
    basis: ghost.simulated ? 'Orbit demo night' : 'Jira comments, status changes and assignee time zones',
  };
}

async function loadCostRate(kvs) {
  const stored = kvs ? await kvs.get(COST_SETTINGS_KEY) : null;
  return (stored && normalizeRate(stored.rate)) || DEFAULT_RATE;
}

async function saveCostRate(kvs, value) {
  const rate = normalizeRate(value);
  if (!rate) throw new Error(`Enter an hourly rate between ${MIN_RATE} and ${MAX_RATE}.`);
  await kvs.set(COST_SETTINGS_KEY, { rate });
  return rate;
}

module.exports = { COST_SETTINGS_KEY, DEFAULT_RATE, normalizeRate, captureWaits, liveHandoffCost, nightHandoffCost, offShiftHours, loadCostRate, saveCostRate };
