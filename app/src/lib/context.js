'use strict';

const { normalizeProjectKey, normalizeIssueKey } = require('./validate');

/**
 * Resolve the project and issue for a resolver invocation.
 * When Jira provides a context key, a crafted payload cannot retarget
 * another project or issue from this page. Invalid keys are dropped.
 */
function projectFrom(req) {
  const ext = (req && req.context && req.context.extension) || {};
  const payload = (req && req.payload) || {};
  const contextProject = normalizeProjectKey(
    (ext.project && ext.project.key) ||
      (ext.jira && ext.jira.project && ext.jira.project.key) ||
      null
  );
  const payloadProject = normalizeProjectKey(payload.projectKey);
  const contextIssue = normalizeIssueKey(ext.issue && ext.issue.key);
  const payloadIssue = normalizeIssueKey(payload.issueKey);
  const rawProject =
    payload.projectKey ||
    (ext.project && ext.project.key) ||
    (ext.jira && ext.jira.project && ext.jira.project.key) ||
    null;
  const rawIssue = payload.issueKey || (ext.issue && ext.issue.key) || null;
  return {
    projectKey: contextProject || payloadProject,
    issueKey: contextIssue || payloadIssue,
    projectKeyRejected: Boolean(rawProject) && !(contextProject || payloadProject),
    issueKeyRejected: Boolean(rawIssue) && !(contextIssue || payloadIssue),
  };
}

module.exports = { projectFrom };
