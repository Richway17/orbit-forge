'use strict';

const BLOCKED_SINCE_RE = /relay-blocked-since:\s*([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.+-]+Z?)/i;

function parseBlockedSince(...texts) {
  for (const text of texts) {
    if (!text) continue;
    const match = String(text).match(BLOCKED_SINCE_RE);
    if (!match) continue;
    const date = new Date(match[1]);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return null;
}

function blockedSinceStamp(date) {
  const value = date instanceof Date ? date : new Date(date);
  return `relay-blocked-since: ${value.toISOString()}`;
}

function blockedSinceHoursAgo(now = new Date(), hours = 14) {
  return new Date(now.getTime() - hours * 60 * 60 * 1000);
}

function formatBlockedAge(ageHours) {
  const rounded = Math.max(0, Math.round(Number(ageHours) || 0));
  return `Blocked ${rounded}h`;
}

module.exports = {
  BLOCKED_SINCE_RE,
  parseBlockedSince,
  blockedSinceStamp,
  blockedSinceHoursAgo,
  formatBlockedAge,
};
