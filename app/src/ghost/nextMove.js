'use strict';

const { snippet } = require('../tax/infer');

const NEXT_MOVE_KEY = (projectKey, windowEnd) => `nextmove:${String(projectKey).toUpperCase()}:${windowEnd}`;
const MAX_WORDS = 60;

function firstName(name) {
  return String(name || '').split(/\s+/)[0] || null;
}

function askFor(brief, key) {
  const item = ((brief.routing && brief.routing.items) || []).find((row) => row.key === key && row.suggestion);
  return item ? item.suggestion : null;
}

function plainReason(text) {
  return snippet(String(text || '').replace(/^[^:]{1,24}:\s*/, '').replace(/[.]+$/, ''), 70);
}

/**
 * Orbit's own next move for the end of Ghost Hours, built only from the brief
 * so every claim carries an issue key. Rovo can rewrite it (save-next-move);
 * the rewrite replaces this draft for the same night.
 */
function draftNextMove(brief) {
  if (!brief) return null;
  const parts = [];
  const keys = [];
  const lanes = new Map(((brief.ghostHours && brief.ghostHours.lanes) || []).map((l) => [l.key, l.waitedHours]));
  // The blocker that cost the most last night goes first.
  const blocker = (brief.agedBlockers || []).slice().sort((a, b) => (lanes.get(b.key) || 0) - (lanes.get(a.key) || 0))[0];
  const finish = (brief.finishThese || [])[0];
  const lock = (brief.doNotReopen || [])[0];
  if (blocker) {
    const ask = askFor(brief, blocker.key);
    const who = ask && ask.displayName ? ` Ask ${firstName(ask.displayName)}${ask.state === 'awake' ? ', awake now' : ask.wakesLocal ? `, up at ${ask.wakesLocal}` : ''}.` : '';
    parts.push(`Unblock ${blocker.key} first: ${String(blocker.summary || '').toLowerCase()}, ${blocker.ageLabel ? blocker.ageLabel.toLowerCase() : 'stuck overnight'}.${who}`);
    keys.push(blocker.key);
  }
  if (finish) {
    const why = plainReason(require('../handoff/draft').reasonOf(finish, brief));
    const said = why ? ` — ${why.charAt(0).toLowerCase()}${why.slice(1)}` : '';
    parts.push(`Then finish ${finish.key}${said}.${/restart/i.test(said) ? '' : ' Do not restart it.'}`);
    keys.push(finish.key);
  }
  if (lock) {
    const key = lock.issueKey || lock.key;
    parts.push(`Leave ${key} closed.`);
    keys.push(key);
  }
  if (!parts.length) return { text: 'Quiet night. Nothing is waiting on you — start your own queue.', keys: [], source: 'orbit' };
  return { text: parts.join(' '), keys: keys.filter(Boolean), source: 'orbit' };
}

function normalizeNextMove(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  const words = clean.split(' ');
  return words.length > MAX_WORDS ? `${words.slice(0, MAX_WORDS).join(' ')}…` : clean;
}

function keysIn(text, allowed) {
  const set = new Set(allowed || []);
  const found = String(text || '').match(/\b[A-Z][A-Z0-9]{1,9}-\d+\b/g) || [];
  return [...new Set(found)].filter((key) => !set.size || set.has(key));
}

module.exports = { NEXT_MOVE_KEY, draftNextMove, normalizeNextMove, keysIn };
