'use strict';

const { hoursSince, wasUpdatedInWindow } = require('./shifts');
const { extractDecisionLocks, hasDecisionLabel, commentText, adfToText } = require('./decisions');
const { parseBlockedSince } = require('./blockedSince');

const ALMOST_DONE_STATUSES = new Set(
  [
    'in review',
    'review',
    'code review',
    'qa',
    'in qa',
    'ready for qa',
    'ready for review',
    'ready for prod',
    'ready for production',
    'ready to merge',
    'almost done',
    'testing',
    'in testing',
    'awaiting merge',
    'pr review',
  ].map((s) => s.toLowerCase())
);

const BLOCKED_STATUSES = new Set(
  ['blocked', 'impediment', 'waiting', 'waiting for support', 'on hold'].map((s) =>
    s.toLowerCase()
  )
);

const BLOCKED_LABELS = new Set(['blocked', 'impediment', 'stalled', 'relay-blocked']);
const HANDOFF_LABELS = new Set(['almost-done', 'relay-finish', 'handoff']);
const AGED_LABELS = new Set(['relay-aged']);

const DEFAULT_BLOCKER_AGE_HOURS = 8;
const ALMOST_DONE_THRESHOLD = 40;

function normalizeStatus(issue) {
  if (!issue) return '';
  if (typeof issue.status === 'string') return issue.status.toLowerCase();
  return ((issue.status && issue.status.name) || '').toLowerCase();
}

function statusCategory(issue) {
  const cat =
    (issue.status && issue.status.statusCategory && issue.status.statusCategory.key) ||
    issue.statusCategory ||
    '';
  return String(cat).toLowerCase();
}

function labelsOf(issue) {
  return (issue.labels || []).map((label) => String(label).toLowerCase());
}

function isDone(issue) {
  return statusCategory(issue) === 'done';
}

function isTodo(issue) {
  const cat = statusCategory(issue);
  return cat === 'new' || cat === 'todo' || cat === 'to-do';
}

function isBlocked(issue) {
  if (BLOCKED_STATUSES.has(normalizeStatus(issue))) return true;
  if (labelsOf(issue).some((label) => BLOCKED_LABELS.has(label))) return true;
  if (issue.flagged === true || issue.flagged === 'Impediment') return true;
  return false;
}

function commentsInWindow(comments, window, now) {
  if (!Array.isArray(comments) || !window) return [];
  return comments.filter((comment) =>
    wasUpdatedInWindow(comment.created || comment.updated, window, now)
  );
}

function almostDoneScore(issue, ctx = {}) {
  const reasons = [];
  let score = 0;
  if (!issue || isDone(issue)) {
    return { score: 0, reasons };
  }

  const status = normalizeStatus(issue);
  const window = ctx.outgoingWindow;
  const now = ctx.now || new Date();
  const comments = ctx.comments || issue.comments || [];

  if (ALMOST_DONE_STATUSES.has(status)) {
    score += 40;
    reasons.push(`Status is ${issue.status && issue.status.name ? issue.status.name : issue.status}`);
  }

  if (labelsOf(issue).some((label) => HANDOFF_LABELS.has(label))) {
    score += 40;
    reasons.push('Marked for handoff');
  }

  if (statusCategory(issue) === 'indeterminate' && wasUpdatedInWindow(issue.updated, window, now)) {
    score += 25;
    reasons.push('Updated during the outgoing shift');
  }

  const recentComments = commentsInWindow(comments, window, now);
  if (recentComments.length > 0) {
    score += 20;
    reasons.push('Active comments during the outgoing shift');
  }

  // To-do work is not "almost done" unless explicitly marked.
  if (isTodo(issue) && !labelsOf(issue).some((label) => HANDOFF_LABELS.has(label))) {
    return { score: 0, reasons: [] };
  }

  return { score, reasons };
}

function isAlmostDone(issue, ctx = {}) {
  return almostDoneScore(issue, ctx).score >= (ctx.threshold || ALMOST_DONE_THRESHOLD);
}


function issueTextPools(issue, comments) {
  const texts = [];
  if (issue && issue.blockedSince) texts.push(String(issue.blockedSince));
  if (issue && issue.description) {
    texts.push(typeof issue.description === 'string' ? issue.description : adfToText(issue.description));
  }
  for (const comment of comments || (issue && issue.comments) || []) {
    texts.push(commentText(comment));
  }
  return texts;
}

function blockedSinceDate(issue, comments) {
  return parseBlockedSince(...issueTextPools(issue, comments));
}

function blockerAgeHoursFor(issue, ctx = {}) {
  const comments = ctx.comments || (issue && issue.comments) || [];
  const since = blockedSinceDate(issue, comments);
  return hoursSince(since || (issue && issue.updated), ctx.now || new Date());
}

function isAgedBlocker(issue, ctx = {}) {
  if (!issue || isDone(issue)) return false;
  const ageHours = blockerAgeHoursFor(issue, ctx);
  if (labelsOf(issue).some((label) => AGED_LABELS.has(label))) return true;
  if (!isBlocked(issue)) return false;
  const threshold = ctx.blockerAgeHours || DEFAULT_BLOCKER_AGE_HOURS;
  return ageHours >= threshold;
}

function classifyIssue(issue, ctx = {}) {
  const comments = ctx.comments || issue.comments || [];
  const almost = almostDoneScore(issue, { ...ctx, comments });
  const locks = extractDecisionLocks(issue, comments);
  const aged = isAgedBlocker(issue, ctx);

  let role = 'other';
  if (almost.score >= (ctx.threshold || ALMOST_DONE_THRESHOLD)) role = 'finish';
  if (aged) role = role === 'finish' ? 'finish' : 'blocker';
  // A locked decision can also be almost-done; surface both, but prefer decision on the panel if that's the only signal.
  if (locks.length && role === 'other') role = 'decision';

  return {
    key: issue.key,
    summary: issue.summary || '',
    assignee: issue.assignee || null,
    status: normalizeStatus(issue),
    role,
    almostDoneScore: almost.score,
    almostDoneReasons: almost.reasons,
    isAgedBlocker: aged,
    blockerAgeHours: aged ? blockerAgeHoursFor(issue, ctx) : 0,
    decisions: locks,
    updated: issue.updated || null,
  };
}

function classifyIssues(issues, ctx = {}) {
  return (issues || []).map((issue) =>
    classifyIssue(issue, {
      ...ctx,
      comments: (ctx.commentsByIssue && ctx.commentsByIssue[issue.key]) || issue.comments || [],
    })
  );
}

module.exports = {
  ALMOST_DONE_STATUSES,
  BLOCKED_STATUSES,
  DEFAULT_BLOCKER_AGE_HOURS,
  ALMOST_DONE_THRESHOLD,
  normalizeStatus,
  statusCategory,
  isBlocked,
  isDone,
  almostDoneScore,
  isAlmostDone,
  isAgedBlocker,
  classifyIssue,
  classifyIssues,
  hasDecisionLabel,
  blockedSinceDate,
  blockerAgeHoursFor,
};
