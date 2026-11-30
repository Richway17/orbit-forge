'use strict';

/**
 * Build the preview brief from the real backend: the eight Lagos–SF demo
 * tickets, Orbit's demo stamps, and compileBrief with an in-memory KVS.
 * Usage: node scripts/preview-brief.js 2026-11-20T22:00:00Z out.json
 */
const { DEMO_ISSUES, withBlockedSince } = require('../src/jira/seed');
const { buildDemoTaxHistory } = require('../src/tax/demo');
const { compileBrief, loadBrief } = require('../src/brief/service');
const { postHandoff } = require('../src/handoff/draft');

const now = new Date(process.argv[2] || '2026-11-20T22:00:00Z');
const store = new Map();
const kvs = {
  get: async (k) => (store.has(k) ? JSON.parse(JSON.stringify(store.get(k))) : undefined),
  set: async (k, v) => store.set(k, JSON.parse(JSON.stringify(v))),
  delete: async (k) => store.delete(k),
};
const TOLU = { accountId: 'tolu', displayName: 'Tolu Adebayo', timeZone: 'Africa/Lagos' };

const issues = (process.argv.includes('--empty') ? [] : DEMO_ISSUES).map((spec, i) => {
  const history = buildDemoTaxHistory(spec.slug, now);
  const created = (history.events && history.events[0] && history.events[0].at) || now.toISOString();
  return {
    key: `SUN-${i + 1}`,
    id: String(10000 + i),
    summary: spec.summary,
    description: spec.description,
    status: { name: (spec.preferStatus || ['In Progress'])[0], statusCategory: { key: 'indeterminate' } },
    statusCategory: 'indeterminate',
    assignee: TOLU,
    updated: now.toISOString(),
    created,
    labels: ['relay-demo', `relay-slug-${spec.slug}`, ...(spec.labels || [])],
    issuetype: { name: 'Task' },
    components: [],
    comments: spec.comment ? [{ id: `c${i}`, body: /^blocker-/.test(spec.slug) ? withBlockedSince(spec.comment, now) : spec.comment, author: TOLU, created, updated: created }] : [],
    taxHistory: history,
    slug: spec.slug,
  };
});

(async () => {
  const fetched = {
    issues,
    commentsByIssue: Object.fromEntries(issues.map((x) => [x.key, x.comments])),
    taxHistories: Object.fromEntries(issues.map((x) => [x.key, x.taxHistory])),
    source: 'jira',
  };
  const compiled = await compileBrief({ kvs, projectKey: 'SUN', clients: { searchProjectIssues: async () => fetched }, now });
  if (process.argv.includes('--posted')) {
    // Real postHandoff code path against a stub Jira that accepts the comment.
    const draftBrief = await loadBrief(kvs, 'SUN', { now, issues, commentsByIssue: fetched.commentsByIssue });
    const ok = async () => ({ ok: true, status: 201, text: async () => '{}' });
    const route = (s, ...v) => s.reduce((a, x, i) => a + x + (i < v.length ? v[i] : ''), '');
    await postHandoff({ kvs, requestJira: ok, route, projectKey: 'SUN', brief: draftBrief, text: draftBrief.handoff.text, issueKeys: draftBrief.handoff.issueKeys, now });
  }
  void compiled;
  const brief = await loadBrief(kvs, 'SUN', { now, issues, commentsByIssue: fetched.commentsByIssue });
  require('fs').writeFileSync(process.argv[3] || '/tmp/preview-brief.json', JSON.stringify(brief, null, 2));
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
