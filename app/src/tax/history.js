'use strict';

const { TAX_PROPERTY } = require('./demo');
const { requireIssueKey, requirePropertyKey } = require('../lib/validate');

async function getIssueProperty(requestJira, route, issueKey, propertyKey) {
  issueKey = requireIssueKey(issueKey);
  propertyKey = requirePropertyKey(propertyKey);
  const response = await requestJira(route`/rest/api/3/issue/${issueKey}/properties/${propertyKey}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (response.status === 404) return null;
  if (!response.ok) return null;
  const body = await response.json();
  return body && body.value ? body.value : body;
}

function historyFromSearchIssue(issue) {
  const props = issue.properties || (issue.fields && issue.fields.properties) || {};
  const value = props[TAX_PROPERTY] || props['orbit-tax-history'];
  if (!value) return null;
  return value.value || value;
}

function eventsFromChangelog(issue, pages) {
  const events = [];
  if (issue && issue.created) {
    events.push({ at: issue.created, type: 'created', to: 'To Do' });
  }
  for (const page of pages || []) {
    for (const history of page.values || page.histories || []) {
      const items = history.items || [];
      const status = items.find((item) => item.field === 'status' || item.fieldId === 'status');
      if (!status) continue;
      const author = history.author || {};
      events.push({
        at: history.created,
        type: 'status',
        actor: author.displayName || null,
        actorZone: author.timeZone || null,
        from: status.fromString,
        to: status.toString,
      });
    }
  }
  return events;
}

async function fetchChangelog(requestJira, route, issueKey) {
  issueKey = requireIssueKey(issueKey);
  const pages = [];
  let startAt = 0;
  for (let i = 0; i < 3; i += 1) {
    const response = await requestJira(
      route`/rest/api/3/issue/${issueKey}/changelog?startAt=${startAt}&maxResults=50`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    if (!response.ok) break;
    const body = await response.json();
    pages.push(body);
    const values = body.values || [];
    startAt += values.length;
    if (startAt >= (body.total || values.length) || !values.length) break;
  }
  return pages;
}

module.exports = {
  getIssueProperty,
  historyFromSearchIssue,
  eventsFromChangelog,
  fetchChangelog,
};
