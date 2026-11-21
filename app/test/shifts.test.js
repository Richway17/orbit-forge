'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_SHIFTS,
  LAGOS_SHIFT,
  LONDON_SHIFT,
  US_WEST_SHIFT,
  isInShift,
  hoursSince,
  wasUpdatedInWindow,
  outgoingIncoming,
  shiftWindowAround,
  isLegacyDefaultShifts,
  normalizeShifts,
} = require('../src/brief/shifts');

const lagos = LAGOS_SHIFT;
const london = LONDON_SHIFT;
const usWest = US_WEST_SHIFT;

describe('default shifts', () => {
  it('is only Lagos handing off to San Francisco', () => {
    assert.deepEqual(DEFAULT_SHIFTS.map((s) => s.id), ['lagos', 'us-west']);
    assert.equal(US_WEST_SHIFT.name, 'San Francisco');
    assert.equal(DEFAULT_SHIFTS.includes(LONDON_SHIFT), false);
  });
});

describe('normalizeShifts', () => {
  it('detects the old Lagos/London/US-West trio', () => {
    assert.equal(isLegacyDefaultShifts([lagos, london, usWest]), true);
    assert.equal(isLegacyDefaultShifts(DEFAULT_SHIFTS), false);
  });

  it('replaces the legacy trio and empty config with the Lagos–SF pair', () => {
    assert.deepEqual(normalizeShifts([lagos, london, usWest]), DEFAULT_SHIFTS);
    assert.deepEqual(normalizeShifts(null), DEFAULT_SHIFTS);
    const custom = [lagos, london];
    assert.equal(normalizeShifts(custom), custom);
  });
});

describe('isInShift', () => {
  it('is true at 10:00 Lagos on a weekday', () => {
    // 10:00 Africa/Lagos = 09:00 UTC
    const now = new Date('2026-11-20T09:00:00.000Z');
    assert.equal(isInShift(lagos, now), true);
  });

  it('is false at 18:00 Lagos exactly (end is exclusive)', () => {
    const now = new Date('2026-11-20T17:00:00.000Z');
    assert.equal(isInShift(lagos, now), false);
  });

  it('is false at 08:59 Lagos', () => {
    const now = new Date('2026-11-20T07:59:00.000Z');
    assert.equal(isInShift(lagos, now), false);
  });

  it('handles an overnight shift wrapping midnight', () => {
    const night = { id: 'night', name: 'Night', timezone: 'Africa/Lagos', start: '22:00', end: '06:00' };
    assert.equal(isInShift(night, new Date('2026-11-20T22:30:00.000Z')), true); // 23:30 Lagos
    assert.equal(isInShift(night, new Date('2026-11-20T04:00:00.000Z')), true); // 05:00 Lagos
    assert.equal(isInShift(night, new Date('2026-11-20T10:00:00.000Z')), false); // 11:00 Lagos
  });
});

describe('hoursSince and wasUpdatedInWindow', () => {
  const now = new Date('2026-11-20T17:05:00.000Z');

  it('returns hours between two instants', () => {
    assert.equal(hoursSince('2026-11-20T09:05:00.000Z', now), 8);
  });

  it('treats invalid dates as infinitely old', () => {
    assert.equal(hoursSince('not-a-date', now), Number.POSITIVE_INFINITY);
  });

  it('detects updates inside the outgoing window', () => {
    const window = {
      start: new Date('2026-11-20T08:00:00.000Z'),
      end: new Date('2026-11-20T17:00:00.000Z'),
    };
    assert.equal(wasUpdatedInWindow('2026-11-20T15:00:00.000Z', window, now), true);
    assert.equal(wasUpdatedInWindow('2026-11-19T15:00:00.000Z', window, now), false);
  });
});

describe('outgoingIncoming', () => {
  it('rejects an empty shift list', () => {
    assert.throws(() => outgoingIncoming([], new Date()), /At least one shift/);
  });

  it('treats Lagos as outgoing just after 18:00 Lagos, with San Francisco incoming', () => {
    // 18:10 Africa/Lagos = 17:10 UTC, 20 November is standard time in the US.
    const now = new Date('2026-11-20T17:10:00.000Z');
    const result = outgoingIncoming(DEFAULT_SHIFTS, now);
    assert.equal(result.outgoing.id, 'lagos');
    assert.equal(result.incoming.id, 'us-west');
    assert.equal(result.incoming.name, 'San Francisco');
    assert.equal(result.outgoing.isActive, false);
  });

  it('still hands Lagos to San Francisco late in the Lagos evening', () => {
    // 23:19 Africa/Lagos = 22:19 UTC. London would have "won" as outgoing
    // if it were still in the default list (it closed later than Lagos).
    const now = new Date('2026-11-20T22:19:00.000Z');
    const result = outgoingIncoming(DEFAULT_SHIFTS, now);
    assert.equal(result.outgoing.id, 'lagos');
    assert.equal(result.incoming.id, 'us-west');
  });

  it('would pick London as outgoing at late evening if London were still configured', () => {
    const now = new Date('2026-11-20T22:19:00.000Z');
    const result = outgoingIncoming([lagos, london, usWest], now);
    assert.equal(result.outgoing.id, 'london');
  });

  it('still returns structured shifts mid-morning in Lagos', () => {
    const now = new Date('2026-11-20T09:30:00.000Z'); // 10:30 Lagos
    const result = outgoingIncoming([lagos, usWest], now);
    assert.ok(result.outgoing.id);
    assert.ok(result.incoming.id);
    assert.ok(result.outgoing.window.end instanceof Date);
    assert.ok(result.incoming.window.start instanceof Date);
  });
});

describe('shiftWindowAround', () => {
  it('reports a lastEnd in the past and a nextStart in the future', () => {
    const now = new Date('2026-11-20T17:10:00.000Z');
    const window = shiftWindowAround(lagos, now);
    assert.ok(window.lastEnd < now);
    assert.ok(window.nextStart > now);
    assert.equal(window.isActive, false);
  });

  it('does not depend on London when asking about Lagos', () => {
    const now = new Date('2026-11-20T17:10:00.000Z');
    const lagosWindow = shiftWindowAround(lagos, now);
    const londonWindow = shiftWindowAround(london, now);
    assert.equal(lagosWindow.shift.id, 'lagos');
    assert.equal(londonWindow.shift.id, 'london');
  });
});
