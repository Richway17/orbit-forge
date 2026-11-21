'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  replaceRelayBranding,
  containsRelay,
  nextCommentBody,
  syncDemoIssueCopy,
  DEMO_ISSUES,
} = require('../src/jira/seed');

describe('replaceRelayBranding', () => {
  it('rewrites Relay as Orbit and leaves Orbit alone', () => {
    assert.equal(
      replaceRelayBranding('Decision: the Relay brief stays dark in both Jira themes — do not reopen.'),
      'Decision: the Orbit brief stays dark in both Jira themes — do not reopen.'
    );
    assert.equal(replaceRelayBranding('the Orbit brief stays dark'), 'the Orbit brief stays dark');
    assert.equal(containsRelay('the Relay brief stays dark'), true);
    assert.equal(containsRelay('the Orbit brief stays dark'), false);
  });
});

describe('nextCommentBody', () => {
  const theme = DEMO_ISSUES.find((spec) => spec.slug === 'decision-theme');

  it('uses the canonical Orbit decision comment for the theme lock', () => {
    const next = nextCommentBody(
      'Decision: the Relay brief stays dark in both Jira themes — do not reopen.',
      theme
    );
    assert.equal(next, theme.comment);
    assert.match(next, /Orbit brief stays dark/);
    assert.equal(nextCommentBody(theme.comment, theme), null);
  });
});

describe('syncDemoIssueCopy', () => {
  it('updates description and comment on a reused theme ticket still saying Relay', async () => {
    const calls = [];
    const requestJira = async (url, opts = {}) => {
      calls.push({ url: String(url), method: (opts.method || 'GET').toUpperCase(), body: opts.body });
      if ((opts.method || 'GET').toUpperCase() === 'GET') {
        return {
          ok: true,
          async text() {
            return JSON.stringify({
              key: 'SUN-6',
              fields: {
                summary: 'Keep the dark brief theme',
                description: {
                  type: 'doc',
                  version: 1,
                  content: [
                    {
                      type: 'paragraph',
                      content: [
                        {
                          type: 'text',
                          text: 'Relay stays on the dark brief, even when Jira is in light mode. This is a locked product decision.',
                        },
                      ],
                    },
                  ],
                },
                comment: {
                  comments: [
                    {
                      id: '10001',
                      body: {
                        type: 'doc',
                        version: 1,
                        content: [
                          {
                            type: 'paragraph',
                            content: [
                              {
                                type: 'text',
                                text: 'Decision: the Relay brief stays dark in both Jira themes — do not reopen.',
                              },
                            ],
                          },
                        ],
                      },
                    },
                  ],
                },
              },
            });
          },
        };
      }
      return { ok: true, async text() { return '{}'; } };
    };
    const route = (strings, ...values) => strings.reduce((acc, part, i) => acc + part + (values[i] ?? ''), '');
    const updated = await syncDemoIssueCopy(requestJira, route, [{ key: 'SUN-6', slug: 'decision-theme' }]);
    assert.deepEqual(updated, ['SUN-6']);
    const putIssue = calls.find((c) => c.method === 'PUT' && c.url.includes('/rest/api/3/issue/SUN-6?notifyUsers=false'));
    const putComment = calls.find((c) => c.method === 'PUT' && c.url.includes('/comment/10001'));
    assert.ok(putIssue, 'should update the issue description');
    assert.ok(putComment, 'should update the decision comment');
    assert.match(putIssue.body, /Orbit stays on the dark brief/);
    assert.doesNotMatch(putIssue.body, /Relay/);
    assert.match(putComment.body, /Orbit brief stays dark/);
    assert.doesNotMatch(putComment.body, /Relay/);
  });


  it('fetches the full comment thread even when the search payload omitted the Relay comment', async () => {
    const calls = [];
    const requestJira = async (url, opts = {}) => {
      const href = String(url);
      calls.push({ url: href, method: (opts.method || 'GET').toUpperCase(), body: opts.body });
      if ((opts.method || 'GET').toUpperCase() === 'GET' && href.includes('/comment')) {
        return {
          ok: true,
          async text() {
            return JSON.stringify({
              comments: [
                {
                  id: '10001',
                  body: 'Decision: the Relay brief stays dark in both Jira themes — do not reopen.',
                },
              ],
            });
          },
        };
      }
      if ((opts.method || 'GET').toUpperCase() === 'GET') {
        return {
          ok: true,
          async text() {
            return JSON.stringify({
              key: 'SUN-6',
              fields: {
                summary: 'Keep the dark brief theme',
                description: 'Orbit stays on the dark brief, even when Jira is in light mode. This is a locked product decision.',
                comment: { comments: [], total: 1 },
              },
            });
          },
        };
      }
      return { ok: true, async text() { return '{}'; } };
    };
    const route = (strings, ...values) => strings.reduce((acc, part, i) => acc + part + (values[i] ?? ''), '');
    const updated = await syncDemoIssueCopy(requestJira, route, [{
      key: 'SUN-6',
      slug: 'decision-theme',
      summary: 'Keep the dark brief theme',
      description: 'Orbit stays on the dark brief, even when Jira is in light mode. This is a locked product decision.',
      comments: [],
    }]);
    assert.deepEqual(updated, ['SUN-6']);
    assert.ok(calls.some((c) => c.method === 'GET' && c.url.includes('/comment?maxResults=100')));
    const putComment = calls.find((c) => c.method === 'PUT' && c.url.includes('/comment/10001'));
    assert.ok(putComment, 'should update the omitted decision comment');
    assert.match(putComment.body, /Orbit brief stays dark/);
    assert.doesNotMatch(putComment.body, /Relay/);
  });

  it('does not write when the copy is already Orbit', async () => {
    const theme = DEMO_ISSUES.find((spec) => spec.slug === 'decision-theme');
    let writes = 0;
    const requestJira = async (url, opts = {}) => {
      if ((opts.method || 'GET').toUpperCase() === 'GET') {
        return {
          ok: true,
          async text() {
            return JSON.stringify({
              key: 'SUN-6',
              fields: {
                summary: theme.summary,
                description: theme.description,
                comment: { comments: [{ id: '1', body: theme.comment }] },
              },
            });
          },
        };
      }
      writes += 1;
      return { ok: true, async text() { return '{}'; } };
    };
    const route = (strings, ...values) => strings.reduce((acc, part, i) => acc + part + (values[i] ?? ''), '');
    const updated = await syncDemoIssueCopy(requestJira, route, [{ key: 'SUN-6', slug: 'decision-theme' }]);
    assert.deepEqual(updated, []);
    assert.equal(writes, 0);
  });
});
