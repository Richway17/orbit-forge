'use strict';

const STOP = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'any', 'can', 'had', 'her',
  'was', 'one', 'our', 'out', 'has', 'have', 'been', 'from', 'that', 'this', 'with',
  'what', 'when', 'which', 'while', 'should', 'would', 'could', 'about', 'into',
  'did', 'does', 'done', 'just', 'than', 'then', 'them', 'they', 'off', 'how',
  'who', 'why', 'its', 'also', 'still',
]);

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP.has(word));
}

function corpusFromBrief(brief, extraDocs = []) {
  const rows = [];
  for (const lock of (brief && brief.doNotReopen) || []) {
    rows.push({
      key: lock.issueKey || lock.key,
      summary: lock.summary || '',
      quote: lock.quote || '',
      text: [lock.summary, lock.quote].filter(Boolean).join('\n'),
      kind: 'decision',
    });
  }
  for (const item of (brief && brief.finishThese) || []) {
    const note = (item.reasons && item.reasons[0]) || item.reason || '';
    rows.push({
      key: item.key,
      summary: item.summary || '',
      quote: note,
      text: [item.summary, note].filter(Boolean).join('\n'),
      kind: 'finish',
    });
  }
  for (const item of (brief && brief.agedBlockers) || []) {
    rows.push({
      key: item.key,
      summary: item.summary || '',
      quote: item.reason || item.ageLabel || '',
      text: [item.summary, item.reason, item.ageLabel].filter(Boolean).join('\n'),
      kind: 'blocker',
    });
  }
  for (const item of (brief && brief.first15) || []) {
    rows.push({
      key: item.key,
      summary: item.summary || '',
      quote: item.reason || item.action || '',
      text: [item.summary, item.action, item.reason].filter(Boolean).join('\n'),
      kind: 'plan',
    });
  }
  for (const doc of extraDocs || []) {
    if (!doc) continue;
    rows.push({
      key: doc.key || doc.id || null,
      summary: doc.title || doc.summary || '',
      quote: doc.excerpt || '',
      text: [doc.title, doc.excerpt, doc.body].filter(Boolean).join('\n'),
      kind: 'confluence',
      url: doc.url || null,
    });
  }
  return rows;
}

function phraseBonus(question, row) {
  const q = String(question).toLowerCase();
  const text = String((row && row.text) || '').toLowerCase();
  let bonus = 0;
  const pairs = [
    [/api(?:\\s+v(?:ersion)?)?|v2|v3/, /api v2|staying on api|api version/],
    [/theme|light mode|dark brief|dark mode/, /dark brief|jira theme/],
    [/typograph|token/, /typograph|token/],
    [/timeout|session copy|empty.state/, /timeout|copy/],
    [/webhook|retry queue/, /webhook|retry/],
    [/caption|renderer/, /caption|renderer/],
    [/certificate|staging cert/, /certificat|staging/],
  ];
  for (const [qre, tre] of pairs) {
    if (qre.test(q) && tre.test(text)) bonus += 0.45;
  }
  if (row.kind === 'decision') bonus += 0.1;
  return bonus;
}

function scoreRow(question, row) {
  const qTokens = tokenize(question);
  if (!qTokens.length || !row) return 0;
  const hay = new Set(tokenize(`${row.summary || ''} ${row.text || ''}`));
  let hits = 0;
  for (const word of qTokens) {
    if (hay.has(word)) hits += 1;
  }
  return hits / qTokens.length + phraseBonus(question, row);
}

/**
 * Try to answer a next-shift question from the Orbit brief and optional
 * Confluence pages. Returns null when evidence is too weak to answer now.
 */
function answerQuestion(question, { brief, extraDocs = [], threshold = 0.55 } = {}) {
  const text = String(question || '').trim();
  if (!text) return { status: 'invalid', error: 'Please enter a question.' };
  const rows = corpusFromBrief(brief, extraDocs)
    .map((row) => ({ ...row, score: scoreRow(text, row) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
  const best = rows[0];
  if (!best || best.score < threshold) {
    return { status: 'queued', answer: null, citations: [], confidence: best ? best.score : 0 };
  }
  const citations = [];
  const seen = new Set();
  for (const row of rows.filter((row) => row.score >= Math.max(threshold - 0.1, best.score - 0.25)).slice(0, 3)) {
    const id = row.key || row.url || row.summary;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    citations.push({
      key: row.key || null,
      quote: row.quote || row.summary || '',
      source: row.kind,
      url: row.url || null,
    });
  }
  return {
    status: 'answered',
    answer: writeAnswer(text, best),
    citations,
    confidence: Math.round(best.score * 100) / 100,
    issueKey: best.key || null,
  };
}

function writeAnswer(question, row) {
  const quote = row.quote ? ` “${row.quote}”` : '';
  const key = row.key ? ` (${row.key})` : '';
  if (row.kind === 'decision') {
    return `Yes — this was already decided.${quote}${key} Do not reopen it.`;
  }
  if (row.kind === 'finish') {
    return `This is almost done on the outgoing shift.${quote}${key} Finish it — do not restart it.`;
  }
  if (row.kind === 'blocker') {
    return `This is still blocked.${quote}${key}`;
  }
  if (row.kind === 'confluence') {
    return `From the linked page${key}:${quote}`;
  }
  return `${row.summary || 'Related work is on the brief.'}${quote}${key}`;
}

module.exports = {
  tokenize,
  corpusFromBrief,
  scoreRow,
  answerQuestion,
};
