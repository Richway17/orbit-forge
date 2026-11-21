'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { extractJiraMessage, friendlyError } = require('../src/lib/errors');

describe('extractJiraMessage', () => {
  it('reads field errors out of a Jira body', () => {
    const raw = 'create Caption renderer polish failed (400): {"errors":{"issuetype":"Issue type is a sub-task but parent issue key or id not specified."}}';
    assert.match(extractJiraMessage(raw), /sub-task/);
  });

  it('reads errorMessages arrays', () => {
    assert.equal(extractJiraMessage('{"errorMessages":["Nope"]}'), 'Nope');
  });
});

describe('friendlyError', () => {
  it('does not surface raw JSON as the user-facing message', () => {
    const raw = 'create Caption renderer polish failed (400): {"errors":{"issuetype":"Issue type is a sub-task but parent issue key or id not specified."}}';
    const result = friendlyError(new Error(raw));
    assert.match(result.message, /sub-task/i);
    assert.equal(result.message.includes('{"errors"'), false);
    assert.match(result.details, /issuetype/);
  });

  it('passes through short plain messages', () => {
    const result = friendlyError(new Error('No usable issue types (Task, Story, or Bug) on this project.'));
    assert.match(result.message, /usable issue types/);
  });

  it('never shows a raw RequestId timeout as the user-facing message', () => {
    const raw = 'There was an error invoking the function - RequestId: 122c016a-4182-4aa2-a4e7-8a6cf25e7073 Error: Task timed out after 25.00 seconds';
    const result = friendlyError(new Error(raw));
    assert.equal(/requestid/i.test(result.message), false);
    assert.match(result.message, /too long|refresh/i);
    assert.match(result.details, /122c016a/);
  });
});
