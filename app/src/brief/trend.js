'use strict';

const { zonedParts, HOUR_MS } = require('./shifts');
const { atLocal } = require('../tax/compute');

const TREND_KEY = (projectKey) => `score-trend:${String(projectKey).toUpperCase()}`;
const WEEKEND = new Set(['Sat', 'Sun']);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const TREND_DISCLAIMER =
  'Demo handoff scores are reconstructed. The two-week trend is seeded so you can see how next-shift validation will look; live scores start from each accepted baton.';

function ymd(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

function labelDay(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  return `${parts.weekday} ${Number(parts.day)} ${MONTHS[parts.month - 1]}`;
}

function startOfLocalDay(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  return atLocal(timeZone, parts.year, parts.month, parts.day, 0, 0);
}

/**
 * Last `count` weekdays in `timeZone`, including today when it is a weekday.
 */
function recentWeekdays(now = new Date(), timeZone = 'Africa/Lagos', count = 10) {
  const instant = now instanceof Date ? now : new Date(now);
  const days = [];
  let cursor = startOfLocalDay(instant, timeZone);
  for (let i = 0; i < 21 && days.length < count; i += 1) {
    const parts = zonedParts(cursor, timeZone);
    if (!WEEKEND.has(parts.weekday)) {
      days.push({
        date: ymd(cursor, timeZone),
        label: labelDay(cursor, timeZone),
        start: cursor.toISOString(),
      });
    }
    cursor = new Date(cursor.getTime() - 24 * HOUR_MS);
    cursor = startOfLocalDay(cursor, timeZone);
  }
  return days.reverse();
}

/**
 * Seeded weekday scores climbing toward today's live combined score.
 * Ends at `todayScore` so the last bar always matches the current card.
 */
function buildDemoTrend({ now = new Date(), timeZone = 'Africa/Lagos', todayScore, todayVerdict = null } = {}) {
  const days = recentWeekdays(now, timeZone, 10);
  const seed = [62, 58, 65, 71, 69, 74, 77, 81, 85];
  return days.map((day, index) => {
    const isToday = index === days.length - 1;
    const score = isToday && typeof todayScore === 'number' ? todayScore : seed[index] != null ? seed[index] : 70;
    const verdict = isToday ? todayVerdict : 'confirmed';
    return {
      date: day.date,
      label: day.label,
      score,
      verdict,
      validated: verdict === 'confirmed' || verdict === 'flagged',
      seeded: !isToday || todayVerdict == null,
    };
  });
}

function summarizeTrend(points, { simulated = false } = {}) {
  const list = Array.isArray(points) ? points : [];
  const first = list[0];
  const last = list[list.length - 1];
  let headline = 'No handoff trend yet.';
  if (first && last && list.length >= 2) {
    const start = first.score;
    const end = last.score;
    if (end > start) headline = `Handoffs improving ${start} → ${end}.`;
    else if (end < start) headline = `Handoffs slipped ${start} → ${end}.`;
    else headline = `Handoffs holding at ${end}.`;
  } else if (last) {
    headline = `Latest handoff score ${last.score}.`;
  }
  return {
    headline,
    points: list,
    simulated,
    disclaimer: simulated || list.some((point) => point.seeded) ? TREND_DISCLAIMER : null,
  };
}

function mergeToday(points, today) {
  const list = Array.isArray(points) ? points.slice() : [];
  if (!today || !today.date) return list;
  const index = list.findIndex((point) => point.date === today.date);
  if (index >= 0) list[index] = { ...list[index], ...today, seeded: false };
  else list.push({ ...today, seeded: false });
  return list;
}

module.exports = {
  TREND_KEY,
  TREND_DISCLAIMER,
  ymd,
  recentWeekdays,
  buildDemoTrend,
  summarizeTrend,
  mergeToday,
};
