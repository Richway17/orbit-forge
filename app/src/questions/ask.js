'use strict';

const { DEFAULT_SHIFTS } = require('../brief/shifts');
const { answerQuestion } = require('./answer');
const { buildQuestion, loadOvernight, saveOvernight, summarizeOvernight } = require('./queue');
const { requireProjectKey, normalizeQuestion } = require('../lib/validate');

async function askOvernight({
  kvs,
  projectKey,
  question,
  brief,
  askedBy,
  now = new Date(),
  shifts = DEFAULT_SHIFTS,
  extraDocs = [],
}) {
  requireProjectKey(projectKey);
  const parsed = normalizeQuestion(question);
  if (parsed.error) return { error: parsed.error };
  const text = parsed.text;
  const result = answerQuestion(text, { brief, extraDocs });
  const record = buildQuestion({
    projectKey,
    question: text,
    askedBy,
    askedFrom: brief && brief.incomingShift && brief.incomingShift.name,
    brief,
    shifts,
    now,
    result,
  });
  const existing = await loadOvernight(kvs, projectKey);
  const next = [record, ...existing.filter((item) => item.id !== record.id && item.question !== text)];
  await saveOvernight(kvs, projectKey, next);
  if (brief) {
    brief.overnight = summarizeOvernight(next, { brief, shifts, now });
  }
  return { question: record, overnight: brief && brief.overnight, brief };
}

module.exports = { askOvernight };
