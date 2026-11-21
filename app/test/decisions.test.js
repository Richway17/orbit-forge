'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  firstMatchingQuote,
  adfToText,
  extractDecisionLocks,
} = require('../src/brief/decisions');

describe('firstMatchingQuote', () => {
  it('picks a decision line from a longer comment', () => {
    const text = 'Thanks for the review.\nDecision: we are staying on API v2 — do not reopen.\nSee you tomorrow.';
    assert.match(firstMatchingQuote(text), /staying on API v2/i);
  });

  it('returns null when there is no decision language', () => {
    assert.equal(firstMatchingQuote('Looks good, left a typo fix.'), null);
  });

  it('recognises “we decided” and “don’t reopen”', () => {
    assert.ok(firstMatchingQuote('We decided to keep the queue single-threaded.'));
    assert.ok(firstMatchingQuote("Don't reopen this until Tolu is back."));
  });
});

describe('adfToText', () => {
  it('flattens a simple ADF document', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'We decided to ship Friday.' }],
        },
      ],
    };
    assert.equal(adfToText(adf).trim(), 'We decided to ship Friday.');
  });
});

describe('extractDecisionLocks', () => {
  const issue = { key: 'REL-12', summary: 'Pick an API version', labels: [] };

  it('extracts a lock from a comment body string', () => {
    const locks = extractDecisionLocks(issue, [
      { body: 'Decision: stay on API v2. Do not reopen.', author: { displayName: 'Tolu' }, created: '2026-11-20T15:00:00.000Z' },
    ]);
    assert.equal(locks.length, 1);
    assert.equal(locks[0].source, 'comment');
    assert.equal(locks[0].author, 'Tolu');
    assert.match(locks[0].quote, /API v2/i);
  });

  it('extracts a lock from a decision label', () => {
    const locks = extractDecisionLocks({ ...issue, labels: ['do-not-reopen'] }, []);
    assert.equal(locks.length, 1);
    assert.equal(locks[0].source, 'label');
  });

  it('extracts a lock from ADF comment bodies', () => {
    const locks = extractDecisionLocks(issue, [
      {
        body: {
          type: 'doc',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'We have decided to keep Postgres.' }] },
          ],
        },
        author: { displayName: 'Alex' },
      },
    ]);
    assert.equal(locks.length, 1);
    assert.match(locks[0].quote, /Postgres/);
  });

  it('deduplicates identical comment locks', () => {
    const comment = { body: 'Final decision: no flags.', author: { displayName: 'Tolu' } };
    const locks = extractDecisionLocks(issue, [comment, comment]);
    assert.equal(locks.length, 1);
  });

  it('collapses a label lock and a quoted comment into one row per issue', () => {
    const locks = extractDecisionLocks(
      { key: 'SUN-5', summary: 'Pick an API version', labels: ['do-not-reopen'] },
      [{ body: 'Decision: we are staying on API v2 — do not reopen.', author: { displayName: 'Tolu' } }]
    );
    assert.equal(locks.length, 1);
    assert.equal(locks[0].issueKey, 'SUN-5');
    assert.match(locks[0].quote, /API v2/);
  });
});
