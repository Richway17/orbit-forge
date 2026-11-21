'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { chooseIssueType, isSubtaskType, typesFromCreatemeta, slugLabel } = require('../src/jira/issueTypes');

describe('chooseIssueType', () => {
  it('never picks Sub-task even though the name matches /task/i', () => {
    const chosen = chooseIssueType([
      { id: '10001', name: 'Sub-task', subtask: true },
      { id: '10000', name: 'Task', subtask: false },
      { id: '10002', name: 'Story', subtask: false },
    ]);
    assert.equal(chosen.id, '10000');
    assert.equal(chosen.name, 'Task');
  });

  it('skips types flagged as subtasks even if they are listed first', () => {
    const chosen = chooseIssueType([
      { id: '1', name: 'Subtask', subtask: true },
      { id: '2', name: 'Bug', subtask: false },
    ]);
    assert.equal(chosen.name, 'Bug');
  });

  it('throws when only sub-tasks exist', () => {
    assert.throws(
      () => chooseIssueType([{ id: '1', name: 'Sub-task', subtask: true }]),
      /No usable issue types/
    );
  });

  it('reads both createmeta shapes', () => {
    assert.equal(typesFromCreatemeta({ values: [{ name: 'Task' }] }).length, 1);
    assert.equal(typesFromCreatemeta({ issueTypes: [{ name: 'Story' }] }).length, 1);
  });

  it('builds a stable slug label', () => {
    assert.equal(slugLabel('almost-review'), 'relay-slug-almost-review');
  });

  it('treats hierarchyLevel -1 as a sub-task', () => {
    assert.equal(isSubtaskType({ name: 'Task', hierarchyLevel: -1 }), true);
  });
});
