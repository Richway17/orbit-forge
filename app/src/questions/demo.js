'use strict';

const { answerQuestion } = require('./answer');
const { buildQuestion } = require('./queue');

const DEMO_QUESTIONS = [
  {
    id: 'q-api-v2',
    question: 'Is the v2 API final?',
    askedBy: { displayName: 'Alex Chen' },
    askedFrom: 'San Francisco',
  },
  {
    id: 'q-dark-theme',
    question: 'Should the brief follow Jira’s light theme?',
    askedBy: { displayName: 'Alex Chen' },
    askedFrom: 'San Francisco',
  },
  {
    id: 'q-typography',
    question: 'What’s left on typography tokens?',
    askedBy: { displayName: 'Alex Chen' },
    askedFrom: 'San Francisco',
  },
  {
    id: 'q-legal',
    question: 'Has legal signed off on the terms of service?',
    askedBy: { displayName: 'Alex Chen' },
    askedFrom: 'San Francisco',
  },
];

function buildDemoQuestions(brief, { now = new Date(), shifts } = {}) {
  const askedAt = now instanceof Date ? now.toISOString() : new Date(now).toISOString();
  return DEMO_QUESTIONS.map((spec) => {
    const result = answerQuestion(spec.question, { brief });
    const record = buildQuestion({
      id: spec.id,
      projectKey: brief && brief.projectKey,
      question: spec.question,
      askedAt,
      askedBy: spec.askedBy,
      askedFrom: spec.askedFrom,
      brief,
      shifts,
      now,
      result,
    });
    return { ...record, demo: true };
  });
}

async function ensureDemoQuestions(kvs, brief, { now = new Date(), shifts, force = false } = {}) {
  if (!kvs || !brief || !brief.projectKey) return [];
  const key = `overnight:${String(brief.projectKey).toUpperCase()}`;
  const existing = await kvs.get(key);
  if (!force && Array.isArray(existing) && existing.length) return existing;
  const records = buildDemoQuestions(brief, { now, shifts });
  await kvs.set(key, records);
  return records;
}

module.exports = {
  DEMO_QUESTIONS,
  buildDemoQuestions,
  ensureDemoQuestions,
};
