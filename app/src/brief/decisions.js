'use strict';

const { replaceRelayBranding } = require('../lib/branding');

const DECISION_PATTERNS = [
  /\bwe (?:have )?decided\b/i,
  /\bdecision\s*:/i,
  /\bfinal decision\b/i,
  /\bdo not reopen\b/i,
  /\bdon't reopen\b/i,
  /\bdo not (?:revisit|relitigate|re-open)\b/i,
  /\blocked (?:in|decision|this)\b/i,
  /\bwon'?t (?:revisit|change|reopen)\b/i,
  /\bstaying on\b/i,
  /\bagreed (?:to|that)\b/i,
  /\bthis is (?:the )?final\b/i,
];

const DECISION_LABELS = new Set(['decision', 'do-not-reopen', 'locked', 'relay-decision']);

function commentText(comment) {
  if (!comment) return '';
  if (typeof comment === 'string') return comment;
  if (typeof comment.body === 'string') return comment.body;
  if (comment.body && typeof comment.body === 'object') {
    return adfToText(comment.body);
  }
  if (comment.text) return String(comment.text);
  return '';
}

function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join(' ');
  if (node.type === 'text') return node.text || '';
  if (Array.isArray(node.content)) {
    const joiner = node.type === 'paragraph' ? '\n' : ' ';
    return node.content.map(adfToText).join(joiner);
  }
  return '';
}

function firstMatchingQuote(text) {
  if (!text) return null;
  const lines = String(text).split(/\n+/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (DECISION_PATTERNS.some((re) => re.test(trimmed))) {
      const quote = replaceRelayBranding(trimmed);
      return quote.length > 220 ? `${quote.slice(0, 217)}…` : quote;
    }
  }
  if (DECISION_PATTERNS.some((re) => re.test(text))) {
    const compact = String(text).replace(/\s+/g, ' ').trim();
    return compact.length > 220 ? `${compact.slice(0, 217)}…` : compact;
  }
  return null;
}

function hasDecisionLabel(issue) {
  const labels = (issue && issue.labels) || [];
  return labels.some((label) => DECISION_LABELS.has(String(label).toLowerCase()));
}

/**
 * Extract locked decisions from an issue's comments, labels, or type.
 */
function extractDecisionLocks(issue, comments = []) {
  const locks = [];
  const key = issue.key || issue.id;

  if (hasDecisionLabel(issue)) {
    locks.push({
      issueKey: key,
      summary: issue.summary || '',
      quote: null,
      source: 'label',
      author: null,
      created: issue.updated || issue.created || null,
    });
  }

  const typeName = (
    (issue.issuetype && issue.issuetype.name) ||
    issue.issueType ||
    ''
  ).toLowerCase();
  if (typeName === 'decision') {
    locks.push({
      issueKey: key,
      summary: issue.summary || '',
      quote: null,
      source: 'issuetype',
      author: null,
      created: issue.updated || issue.created || null,
    });
  }

  for (const comment of comments) {
    const text = commentText(comment);
    const quote = firstMatchingQuote(text);
    if (!quote) continue;
    locks.push({
      issueKey: key,
      summary: issue.summary || '',
      quote,
      source: 'comment',
      author:
        (comment.author && (comment.author.displayName || comment.author.accountId)) ||
        null,
      created: comment.created || comment.updated || null,
    });
  }

  const byKey = new Map();
  for (const lock of locks) {
    const prev = byKey.get(lock.issueKey);
    if (!prev) {
      byKey.set(lock.issueKey, lock);
      continue;
    }
    // Prefer a quoted comment over a title-only label lock (SUN-5/SUN-6 were listed twice).
    if (!prev.quote && lock.quote) byKey.set(lock.issueKey, lock);
  }
  return [...byKey.values()];
}

module.exports = {
  DECISION_PATTERNS,
  DECISION_LABELS,
  commentText,
  adfToText,
  firstMatchingQuote,
  extractDecisionLocks,
  hasDecisionLabel,
};
