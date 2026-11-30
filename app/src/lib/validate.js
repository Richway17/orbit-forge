'use strict';

/**
 * Guard rails for values that reach Jira JQL, REST paths, or KVS keys.
 * Jira Cloud project keys are 2–10 characters: a letter followed by letters or digits.
 */

const PROJECT_KEY_RE = /^[A-Z][A-Z0-9]{1,9}$/;
const ISSUE_KEY_RE = /^[A-Z][A-Z0-9]{1,9}-\d{1,8}$/;
const PROPERTY_KEY_RE = /^[a-z][a-z0-9-]{1,49}$/;
const QUESTION_MAX = 500;
const REASON_MAX = 400;
const VERDICTS = new Set(['confirmed', 'flagged']);

function normalizeProjectKey(value) {
  if (value == null || value === '') return null;
  const key = String(value).trim().toUpperCase();
  return PROJECT_KEY_RE.test(key) ? key : null;
}

function requireProjectKey(value) {
  const key = normalizeProjectKey(value);
  if (!key) {
    const err = new Error('Enter a valid Jira project key, for example SUN or ENG.');
    err.code = 'INVALID_PROJECT_KEY';
    throw err;
  }
  return key;
}

function normalizeIssueKey(value) {
  if (value == null || value === '') return null;
  const key = String(value).trim().toUpperCase();
  return ISSUE_KEY_RE.test(key) ? key : null;
}

function requireIssueKey(value) {
  const key = normalizeIssueKey(value);
  if (!key) {
    const err = new Error('Enter a valid Jira issue key, for example SUN-8.');
    err.code = 'INVALID_ISSUE_KEY';
    throw err;
  }
  return key;
}

function requirePropertyKey(value) {
  const key = String(value || '').trim();
  if (!PROPERTY_KEY_RE.test(key)) {
    const err = new Error('Invalid issue property key.');
    err.code = 'INVALID_PROPERTY_KEY';
    throw err;
  }
  return key;
}

function projectSearchJql(projectKey) {
  const key = requireProjectKey(projectKey);
  // Demo tickets stay in scope even when nobody touched them for days.
  return `project = "${key}" AND (updated >= -3d OR labels = "relay-demo") ORDER BY updated DESC`;
}

function normalizeQuestion(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return { error: 'Please enter a question.' };
  if (text.length > QUESTION_MAX) {
    return { error: `Keep overnight questions to ${QUESTION_MAX} characters or fewer.` };
  }
  return { text };
}

function normalizeVerdict(value) {
  const verdict = String(value || 'confirmed').trim().toLowerCase();
  return VERDICTS.has(verdict) ? verdict : 'confirmed';
}

function normalizeReason(value) {
  if (value == null) return null;
  const text = String(value).trim();
  if (!text) return null;
  return text.length > REASON_MAX ? text.slice(0, REASON_MAX) : text;
}

module.exports = {
  PROJECT_KEY_RE,
  ISSUE_KEY_RE,
  QUESTION_MAX,
  REASON_MAX,
  normalizeProjectKey,
  requireProjectKey,
  normalizeIssueKey,
  requireIssueKey,
  requirePropertyKey,
  projectSearchJql,
  normalizeQuestion,
  normalizeVerdict,
  normalizeReason,
};
