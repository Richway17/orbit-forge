'use strict';

const LAGOS_SHIFT = {
  id: 'lagos',
  name: 'Lagos',
  timezone: 'Africa/Lagos',
  start: '09:00',
  end: '18:00',
};

const US_WEST_SHIFT = {
  id: 'us-west',
  name: 'San Francisco',
  timezone: 'America/Los_Angeles',
  start: '09:00',
  end: '18:00',
};

// Optional extra shift. Not in the default pair — at 11pm Lagos, a London
// 09:00–18:00 window would otherwise become "outgoing" because it ended later.
const LONDON_SHIFT = {
  id: 'london',
  name: 'London',
  timezone: 'Europe/London',
  start: '09:00',
  end: '18:00',
};

const DEFAULT_SHIFTS = [LAGOS_SHIFT, US_WEST_SHIFT];

function shiftIds(shifts) {
  return (shifts || []).map((s) => s.id).join(',');
}

/** True when stored config is the old Lagos/London/US-West default trio. */
function isLegacyDefaultShifts(shifts) {
  if (!Array.isArray(shifts) || shifts.length !== 3) return false;
  return shiftIds(shifts) === 'lagos,london,us-west';
}

function normalizeShifts(shifts) {
  if (isLegacyDefaultShifts(shifts) || !Array.isArray(shifts) || !shifts.length) {
    return DEFAULT_SHIFTS;
  }
  return shifts;
}

const SHIFT_ID_RE = /^[a-z][a-z0-9-]{0,39}$/;
const SHIFT_TZ_RE = /^[A-Za-z_+-]{1,40}(?:\/[A-Za-z_+-]{1,40})+$/;

function sanitizeShifts(shifts) {
  if (!Array.isArray(shifts) || !shifts.length) {
    throw new Error('At least one shift is required');
  }
  if (shifts.length > 6) {
    throw new Error('At most six shifts can be configured.');
  }
  return shifts.map((raw, index) => {
    if (!raw || typeof raw !== 'object') {
      throw new Error(`Shift ${index + 1} is invalid.`);
    }
    const id = String(raw.id || '').trim().toLowerCase();
    const name = String(raw.name || '').trim();
    const timezone = String(raw.timezone || '').trim();
    const start = String(raw.start || '').trim();
    const end = String(raw.end || '').trim();
    if (!SHIFT_ID_RE.test(id)) {
      throw new Error('Each shift needs a short id, like lagos or us-west.');
    }
    if (!name || name.length > 60) {
      throw new Error('Each shift needs a city name of 60 characters or fewer.');
    }
    if (!SHIFT_TZ_RE.test(timezone)) {
      throw new Error(`Unknown time zone: ${timezone}`);
    }
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date());
    } catch {
      throw new Error(`Unknown time zone: ${timezone}`);
    }
    parseHm(start);
    parseHm(end);
    return { id, name, timezone, start, end };
  });
}

const HOUR_MS = 60 * 60 * 1000;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function parseHm(hm) {
  const [h, m] = String(hm).split(':').map((part) => Number(part));
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    throw new Error(`Invalid time: ${hm}`);
  }
  return { h, m };
}

function zonedParts(date, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  });
  const map = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
    weekday: map.weekday,
  };
}

function minutesOfDay(hm) {
  const { h, m } = parseHm(hm);
  return h * 60 + m;
}

/**
 * Whether `now` falls inside a shift's local start–end window.
 * Overnight shifts (end <= start) wrap midnight.
 */
function isInShift(shift, now = new Date()) {
  const parts = zonedParts(now, shift.timezone);
  const current = parts.hour * 60 + parts.minute;
  const start = minutesOfDay(shift.start);
  const end = minutesOfDay(shift.end);
  if (end > start) {
    return current >= start && current < end;
  }
  return current >= start || current < end;
}

function hoursSince(iso, now = new Date()) {
  const then = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(then.getTime())) return Number.POSITIVE_INFINITY;
  return (now.getTime() - then.getTime()) / HOUR_MS;
}

function wasUpdatedInWindow(iso, window, now = new Date()) {
  if (!window || !window.start || !window.end) return false;
  const then = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(then.getTime())) return false;
  return then >= window.start && then <= window.end && then <= now;
}

function localOffsetMs(timeZone, now) {
  const parts = zonedParts(now, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );
  return asUtc - now.getTime();
}

function wallTimeToUtc(parts, minutes, offsetMs) {
  const utcMs = Date.UTC(parts.year, parts.month - 1, parts.day, 0, minutes, 0);
  return utcMs - offsetMs;
}

/**
 * The most recent completed occurrence of a shift, and the next one.
 */
function shiftWindowAround(shift, now = new Date()) {
  const parts = zonedParts(now, shift.timezone);
  const startMins = minutesOfDay(shift.start);
  const endMins = minutesOfDay(shift.end);
  const offsetMs = localOffsetMs(shift.timezone, now);

  const todayStart = wallTimeToUtc(parts, startMins, offsetMs);
  let todayEnd = wallTimeToUtc(parts, endMins, offsetMs);
  if (endMins <= startMins) {
    todayEnd += 24 * HOUR_MS;
  }

  const durationMs =
    endMins > startMins
      ? (endMins - startMins) * 60 * 1000
      : (24 * 60 - startMins + endMins) * 60 * 1000;

  let lastEnd;
  if (now.getTime() >= todayEnd) {
    lastEnd = new Date(todayEnd);
  } else if (isInShift(shift, now)) {
    lastEnd = new Date(todayEnd - 24 * HOUR_MS);
  } else {
    lastEnd = new Date(todayEnd - 24 * HOUR_MS);
  }
  const lastStart = new Date(lastEnd.getTime() - durationMs);

  let upcomingStart = new Date(todayStart);
  if (upcomingStart.getTime() <= now.getTime()) {
    upcomingStart = new Date(todayStart + 24 * HOUR_MS);
  }
  const upcomingEnd = new Date(upcomingStart.getTime() + durationMs);

  let currentStart = null;
  let currentEnd = null;
  const active = isInShift(shift, now);
  if (active) {
    if (now.getTime() >= todayStart && now.getTime() < todayEnd) {
      currentStart = new Date(todayStart);
      currentEnd = new Date(todayEnd);
    } else {
      currentEnd = new Date(todayEnd <= now.getTime() ? todayEnd + 24 * HOUR_MS : todayEnd);
      currentStart = new Date(currentEnd.getTime() - durationMs);
    }
  }

  return {
    shift,
    lastStart,
    lastEnd,
    nextStart: upcomingStart,
    nextEnd: upcomingEnd,
    currentStart,
    currentEnd,
    isActive: active,
  };
}

/**
 * Pick the outgoing shift (most recently ended, preferring one that just ended)
 * and the incoming shift (next to start in a different timezone).
 */
function outgoingIncoming(shifts = DEFAULT_SHIFTS, now = new Date()) {
  if (!Array.isArray(shifts) || shifts.length === 0) {
    throw new Error('At least one shift is required');
  }

  const windows = shifts.map((shift) => shiftWindowAround(shift, now));
  const justEnded = windows
    .filter((w) => !w.isActive)
    .sort((a, b) => b.lastEnd - a.lastEnd);

  const recent = justEnded.find((w) => now - w.lastEnd <= 3 * HOUR_MS);
  const outgoing =
    recent ||
    justEnded[0] ||
    windows.slice().sort((a, b) => b.lastEnd - a.lastEnd)[0];

  const batonAfter = outgoing.lastEnd;
  const graceMs = 30 * 60 * 1000;

  function receivingStart(window) {
    const candidates = [window.nextStart, window.currentStart, window.lastStart].filter(Boolean);
    const soon = candidates
      .filter((date) => date.getTime() >= batonAfter.getTime() - graceMs)
      .sort((a, b) => a - b);
    return soon[0] || window.nextStart;
  }

  const others = windows
    .filter((w) => w.shift.id !== outgoing.shift.id)
    .sort((a, b) => receivingStart(a) - receivingStart(b));

  const incoming = others[0] || outgoing;

  return {
    outgoing: {
      ...outgoing.shift,
      window: { start: outgoing.lastStart, end: outgoing.lastEnd },
      isActive: outgoing.isActive,
    },
    incoming: {
      ...incoming.shift,
      window: { start: incoming.nextStart, end: incoming.nextEnd },
      isActive: incoming.isActive,
    },
    active: windows.filter((w) => w.isActive).map((w) => w.shift),
    now,
  };
}

function formatClock(date, timeZone) {
  const parts = zonedParts(date, timeZone);
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

module.exports = {
  LAGOS_SHIFT,
  US_WEST_SHIFT,
  LONDON_SHIFT,
  DEFAULT_SHIFTS,
  isLegacyDefaultShifts,
  normalizeShifts,
  sanitizeShifts,
  HOUR_MS,
  isInShift,
  hoursSince,
  wasUpdatedInWindow,
  shiftWindowAround,
  outgoingIncoming,
  formatClock,
  zonedParts,
  minutesOfDay,
};
