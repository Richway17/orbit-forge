'use strict';

const { snippet } = require('../tax/infer');
const { addIssueComment } = require('../jira/write');
const { normalizeIssueKey, requireProjectKey } = require('../lib/validate');

/**
 * The handoff note. Orbit drafts it from the brief (every line cites a key);
 * Rovo or the user can rewrite it; posting puts the same note on each cited
 * ticket so the incoming shift finds it where they work.
 */

const HANDOFF_KEY = (projectKey, endedAt) => `handoff:${String(projectKey).toUpperCase()}:${endedAt || 'latest'}`;
const MAX_TEXT = 1500;
const LOG_KEY = (projectKey) => `handofflog:${String(projectKey).toUpperCase()}`;
const MAX_LOG = 20;
const MAX_TICKETS = 5;

const GENERIC_RE = /^(status is|marked for handoff|updated during|active comments|ticket created|moved to)/i;

/** The most specific thing anyone said about a ticket: a person's words beat Orbit's generic reasons. */
function reasonOf(item, brief) {
  const events = ((brief && brief.ghostHours && brief.ghostHours.events) || []).filter((e) => e.key === item.key && e.label && !GENERIC_RE.test(e.label));
  const spoken = events.length ? events[events.length - 1].label : null;
  const raw = spoken || (item.reasons || []).find((r) => !GENERIC_RE.test(String(r))) || '';
  return snippet(String(raw).replace(/^[^:]{1,24}:\s*/, ''), 80);
}

/** How close a ticket is to done: review and QA beat in-progress; Orbit's score breaks ties. */
function closeness(item) {
  const status = String(item.status || '').toLowerCase();
  const stage = /review|qa|test|ready|merge/.test(status) ? 2 : /progress|doing|develop/.test(status) ? 1 : 0;
  return stage * 1000 + (Number(item.score) || 0);
}

function shortZone(tz) {
  if (tz === 'America/Los_Angeles') return 'PT';
  if (tz === 'Africa/Lagos') return 'WAT';
  return String(tz || '').split('/').pop().replace(/_/g, ' ');
}

function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function draftHandoff(brief, { guard, cost } = {}) {
  if (!brief) return null;
  const from = (brief.outgoingShift && brief.outgoingShift.name) || 'Outgoing shift';
  const to = (brief.incomingShift && brief.incomingShift.name) || 'incoming shift';
  const lines = [];
  const keys = [];
  // Most urgent first: what is stuck, who can unstick it, what is nearly done, what stays closed.
  for (const item of (brief.agedBlockers || []).slice().sort((a, b) => (b.ageHours || 0) - (a.ageHours || 0)).slice(0, 2)) {
    const age = String(item.ageLabel || 'stuck overnight').toLowerCase();
    lines.push({ tag: 'Unblock', key: item.key, text: `${item.summary} — ${age}${item.sinceLabel ? `, ${item.sinceLabel}` : ''}` });
    keys.push(item.key);
  }
  const ask = ((brief.routing && brief.routing.items) || []).find((row) => row.key && row.suggestion && row.suggestion.copy);
  if (ask) {
    const s = ask.suggestion;
    const when = s.state === 'awake' ? 'on shift now' : s.wakesLocal ? `up at ${s.wakesLocal}` : null;
    const who = s.displayName ? `${s.displayName}${when ? ` (${when})` : ''}${s.reason ? ` — ${s.reason}` : ''}` : String(s.copy).replace(/^ask\s+/i, '');
    lines.push({ tag: 'Ask', key: ask.key, text: who });
  }
  const finish = (brief.finishThese || []).map((item, i) => ({ item, i })).sort((a, b) => closeness(b.item) - closeness(a.item) || a.i - b.i);
  for (const { item } of finish.slice(0, 2)) {
    lines.push({ tag: 'Finish', key: item.key, text: [item.summary, reasonOf(item, brief)].filter(Boolean).join(' — ') });
    keys.push(item.key);
  }
  const lock = (brief.doNotReopen || [])[0];
  if (lock) lines.push({ tag: 'Leave closed', key: lock.issueKey || lock.key, text: capitalize(snippet(String(lock.quote || lock.summary || '').replace(/^decision:\s*/i, ''), 80)) });
  const header = `Orbit handoff · ${from} → ${to}`;
  const costLine = cost && cost.hours
    ? `Since ${cost.sinceLocal ? `${cost.sinceLocal} ${shortZone(cost.sinceTz)}` : 'last handoff'}: ${cost.hours} h waited on a sleeping city across ${cost.tickets} tickets`
    : null;
  const text = [
    header,
    ...lines.map((line) => `${line.tag} ${line.key}: ${String(line.text).replace(/\.+$/, '')}`),
    costLine,
    guard && guard.footer,
  ].filter(Boolean).join('\n');
  return { from, to, header, lines, text, issueKeys: [...new Set(keys)].slice(0, MAX_TICKETS), footer: (guard && guard.footer) || null };
}

function cleanText(text) {
  const clean = String(text || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
  if (!clean) throw new Error('Write the handoff note before posting it.');
  return clean.length > MAX_TEXT ? `${clean.slice(0, MAX_TEXT - 1)}…` : clean;
}

function briefKeys(brief) {
  const set = new Set();
  for (const row of [...(brief.finishThese || []), ...(brief.agedBlockers || []), ...(brief.first15 || [])]) if (row.key) set.add(row.key);
  for (const row of brief.doNotReopen || []) if (row.issueKey || row.key) set.add(row.issueKey || row.key);
  for (const row of (brief.timeZoneTax && brief.timeZoneTax.tickets) || []) if (row.key) set.add(row.key);
  return set;
}

/** Only keys that are on this project's brief can receive a handoff comment. */
function pickTargets(brief, requested) {
  const allowed = briefKeys(brief);
  const list = (Array.isArray(requested) ? requested : String(requested || '').split(/[\s,]+/))
    .map((key) => normalizeIssueKey(key))
    .filter(Boolean);
  const chosen = (list.length ? list : (draftHandoff(brief) || {}).issueKeys || []).filter((key) => allowed.has(key));
  return [...new Set(chosen)].slice(0, MAX_TICKETS);
}

async function postHandoff({ kvs, requestJira, route, projectKey, brief, text, issueKeys, via = 'orbit', now = new Date() }) {
  projectKey = requireProjectKey(projectKey);
  const note = cleanText(text);
  const targets = pickTargets(brief, issueKeys);
  if (!targets.length) throw new Error('None of those tickets are on this brief. Use keys from Finish these or Aged blockers.');
  const postedTo = [];
  const failed = [];
  for (const key of targets) {
    try {
      await addIssueComment(requestJira, route, key, note);
      postedTo.push(key);
    } catch (err) {
      failed.push({ key, error: (err && err.message) || 'failed' });
    }
  }
  const record = { postedAt: now.toISOString(), postedTo, failed: failed.map((f) => f.key), via, text: note };
  if (kvs && postedTo.length) {
    await kvs.set(HANDOFF_KEY(projectKey, brief.outgoingShift && brief.outgoingShift.endedAt), record);
    const log = (await kvs.get(LOG_KEY(projectKey))) || [];
    const entry = {
      ...record,
      from: brief.outgoingShift && brief.outgoingShift.name,
      to: brief.incomingShift && brief.incomingShift.name,
      waitedHours: brief.handoffCost ? brief.handoffCost.hours : null,
    };
    await kvs.set(LOG_KEY(projectKey), [entry, ...(Array.isArray(log) ? log : [])].slice(0, MAX_LOG));
  }
  return record;
}

async function loadHandoffLog(kvs, projectKey) {
  const log = kvs ? await kvs.get(LOG_KEY(projectKey)) : null;
  return Array.isArray(log) ? log : [];
}

module.exports = { loadHandoffLog, LOG_KEY, reasonOf, HANDOFF_KEY, draftHandoff, pickTargets, postHandoff, cleanText };
