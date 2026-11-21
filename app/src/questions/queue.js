'use strict';

const { shiftWindowAround, zonedParts, HOUR_MS, DEFAULT_SHIFTS } = require('../brief/shifts');
const { findShift } = require('../tax/compute');

const overnightKey = (projectKey) => `overnight:${String(projectKey).toUpperCase()}`;

function isWeekend(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  return parts.weekday === 'Sat' || parts.weekday === 'Sun';
}

/**
 * Next weekday start of a shift, skipping Saturday and Sunday in that city.
 */
function nextWeekdayShiftStart(shift, now = new Date()) {
  if (!shift) return null;
  let cursor = now instanceof Date ? now : new Date(now);
  for (let i = 0; i < 8; i += 1) {
    const window = shiftWindowAround(shift, cursor);
    const start = window.nextStart;
    if (start && !isWeekend(start, shift.timezone)) return start;
    cursor = new Date((start || cursor).getTime() + 12 * HOUR_MS);
  }
  return shiftWindowAround(shift, now).nextStart;
}

function hoursUntil(date, now = new Date()) {
  if (!date) return 0;
  const ms = date.getTime() - now.getTime();
  if (ms <= 0) return 0;
  return Math.round((ms / HOUR_MS) * 10) / 10;
}

function waitingForShift(brief, shifts = DEFAULT_SHIFTS, now = new Date()) {
  const outgoing = brief && brief.outgoingShift;
  const configured = findShift(shifts, outgoing && (outgoing.id || outgoing.name || outgoing.timezone));
  return configured || (shifts && shifts[0]) || null;
}

function formatHours(hours) {
  const rounded = Math.round(Number(hours) || 0);
  return rounded === 1 ? '1 hour' : `${rounded} hours`;
}

function summarizeOvernight(records = [], { brief, shifts = DEFAULT_SHIFTS, now = new Date() } = {}) {
  const items = Array.isArray(records) ? records : [];
  const answered = items.filter((item) => item.status === 'answered');
  const queued = items.filter((item) => item.status === 'queued');
  const hoursSaved = Math.round(answered.reduce((sum, item) => sum + (Number(item.hoursSaved) || 0), 0));
  const target = waitingForShift(brief, shifts, now);
  const morningName = target ? target.name : (brief && brief.outgoingShift && brief.outgoingShift.name) || 'the other city';
  const headline = items.length
    ? `${answered.length} of ${items.length} answered, ${Math.round(hoursSaved)} waiting hours saved.`
    : 'No overnight questions yet.';
  return {
    headline,
    answeredCount: answered.length,
    queuedCount: queued.length,
    total: items.length,
    hoursSaved,
    waitingFor: morningName,
    nextMorning: target && nextWeekdayShiftStart(target, now) ? nextWeekdayShiftStart(target, now).toISOString() : null,
    questions: items,
  };
}

function buildQuestion({
  id,
  projectKey,
  question,
  askedAt,
  askedBy,
  askedFrom,
  brief,
  shifts = DEFAULT_SHIFTS,
  now = new Date(),
  result,
}) {
  const when = askedAt || (now instanceof Date ? now : new Date(now)).toISOString();
  const instant = now instanceof Date ? now : new Date(now);
  const target = waitingForShift(brief, shifts, instant);
  const morning = nextWeekdayShiftStart(target, instant);
  const hoursSaved = result && result.status === 'answered' ? hoursUntil(morning, instant) : 0;
  return {
    id: id || `q-${Date.now()}`,
    projectKey: projectKey ? String(projectKey).toUpperCase() : null,
    question,
    askedAt: when,
    askedBy: askedBy || null,
    askedFrom: askedFrom || (brief && brief.incomingShift && brief.incomingShift.name) || null,
    waitingFor: (target && target.name) || null,
    deliverAt: morning ? morning.toISOString() : null,
    status: result && result.status === 'answered' ? 'answered' : 'queued',
    answer: result && result.answer ? result.answer : null,
    citations: (result && result.citations) || [],
    hoursSaved,
    confidence: result && result.confidence,
    source: 'orbit',
  };
}

async function loadOvernight(kvs, projectKey) {
  if (!kvs || !projectKey) return [];
  const stored = await kvs.get(overnightKey(projectKey));
  return Array.isArray(stored) ? stored : [];
}

async function saveOvernight(kvs, projectKey, records) {
  if (!kvs || !projectKey) return records;
  await kvs.set(overnightKey(projectKey), records);
  return records;
}

module.exports = {
  overnightKey,
  nextWeekdayShiftStart,
  hoursUntil,
  waitingForShift,
  summarizeOvernight,
  buildQuestion,
  loadOvernight,
  saveOvernight,
  formatHours,
};
