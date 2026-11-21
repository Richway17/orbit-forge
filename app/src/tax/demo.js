'use strict';

const { zonedParts } = require('../brief/shifts');
const { atLocal, ymd } = require('./compute');

const LAGOS = 'Africa/Lagos';
const SF = 'America/Los_Angeles';

function calendarDate(now, timeZone, dayOffset) {
  const parts = zonedParts(now, timeZone);
  const utcMidnight = Date.UTC(parts.year, parts.month - 1, parts.day);
  const shifted = new Date(utcMidnight - dayOffset * 24 * 60 * 60 * 1000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function atZone(now, timeZone, dayOffset, hm) {
  const date = calendarDate(now, timeZone, dayOffset);
  const [h, m] = String(hm).split(':').map(Number);
  return atLocal(timeZone, date.year, date.month, date.day, h, m).toISOString();
}

function ev(at, fields) {
  return { at, ...fields };
}

/**
 * Multi-day reconstructed history for a demo ticket.
 * Times are relative to `now` in Lagos or San Francisco local time.
 * dayOffset 0 is today in that city.
 */
function buildDemoTaxHistory(slug, now = new Date()) {
  const L = (daysAgo, hm) => atZone(now, LAGOS, daysAgo, hm);
  const S = (daysAgo, hm) => atZone(now, SF, daysAgo, hm);
  const tolu = { actor: 'Tolu Adebayo', actorZone: LAGOS };
  const alex = { actor: 'Alex Chen', actorZone: SF };
  let events = [];

  switch (slug) {
    case 'blocker-certs':
      events = [
        ev(L(2, '09:20'), { type: 'created', ...tolu, to: 'To Do' }),
        ev(L(2, '11:15'), { type: 'status', ...tolu, from: 'To Do', to: 'In Progress' }),
        ev(L(2, '16:40'), { type: 'comment', ...tolu, label: 'Staging cert expired', waitingOn: SF }),
      ];
      break;
    case 'blocker-copy':
      events = [
        ev(L(3, '10:00'), { type: 'created', ...tolu, to: 'In Progress' }),
        ev(L(2, '16:50'), { type: 'comment', ...tolu, label: 'Blocked on client copy — Alex to escalate', waitingOn: SF }),
      ];
      break;
    case 'almost-auth':
      events = [
        ev(L(1, '09:30'), { type: 'created', ...tolu, to: 'In Progress' }),
        ev(L(1, '17:40'), { type: 'comment', ...tolu, label: 'Logic is in — need the copy', waitingOn: SF }),
        ev(S(0, '09:20'), { type: 'comment', ...alex, label: 'Picking this up' }),
      ];
      break;
    case 'almost-queue':
      events = [
        ev(L(2, '10:15'), { type: 'created', ...tolu, to: 'In Progress' }),
        ev(L(1, '17:10'), { type: 'comment', ...tolu, label: 'One test left', waitingOn: SF }),
      ];
      break;
    case 'almost-progress':
      events = [
        ev(L(2, '09:50'), { type: 'created', ...tolu, to: 'In Progress' }),
        ev(L(2, '17:25'), { type: 'comment', ...tolu, label: 'Tokens almost done', waitingOn: SF }),
        ev(S(1, '16:40'), { type: 'comment', ...alex, label: 'Need the last two sizes', waitingOn: LAGOS }),
        ev(L(1, '11:05'), { type: 'comment', ...tolu, label: 'Last sizes are in', waitingOn: SF }),
      ];
      break;
    case 'almost-review':
      events = [
        ev(L(2, '09:10'), { type: 'created', ...tolu, to: 'In Progress' }),
        ev(L(1, '16:55'), { type: 'status', ...tolu, to: 'In Review', waitingOn: SF }),
        ev(L(1, '17:20'), { type: 'comment', ...tolu, label: 'Ready to merge', waitingOn: SF }),
      ];
      break;
    case 'decision-api':
      events = [
        ev(L(3, '09:40'), { type: 'created', ...tolu, to: 'In Progress' }),
        ev(S(3, '11:20'), { type: 'comment', ...alex, label: 'Can we move to v3?', waitingOn: LAGOS }),
        ev(L(2, '10:05'), { type: 'comment', ...tolu, label: 'Staying on API v2 — decision locked', waitingOn: null, to: 'To Do' }),
      ];
      break;
    case 'decision-theme':
      events = [
        ev(L(2, '11:30'), { type: 'created', ...tolu, to: 'In Progress' }),
        ev(S(3, '16:40'), { type: 'comment', ...alex, label: 'Should the brief follow Jira theme?', waitingOn: LAGOS }),
        ev(L(2, '10:20'), { type: 'comment', ...tolu, label: 'Keep the dark brief — decision locked', waitingOn: null, to: 'To Do' }),
      ];
      break;
    case 'quiet':
      events = [
        ev(L(0, '14:00'), { type: 'created', ...tolu, to: 'To Do' }),
      ];
      break;
    default:
      events = [];
  }

  return {
    source: 'demo',
    disclaimer:
      'Demo history is reconstructed. Jira cannot backdate changelog entries, so these timelines come from Orbit demo stamps on each ticket.',
    slug,
    generatedFor: ymd(now, LAGOS),
    events,
  };
}

const TAX_PROPERTY = 'orbit-tax-history';

module.exports = {
  TAX_PROPERTY,
  buildDemoTaxHistory,
  atZone,
};
