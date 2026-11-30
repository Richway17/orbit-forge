'use strict';

const { projectSearchJql } = require('../lib/validate');

/**
 * Jira REST helpers. The only live issue source for resolver, Rovo, and
 * scheduled compiles. Project keys are validated before they are placed in JQL.
 */

const ISSUE_FIELDS = [
  'summary',
  'status',
  'assignee',
  'updated',
  'created',
  'labels',
  'issuetype',
  'comment',
  'priority',
  'description',
  'components',
];

/**
 * Status and assignee changes from an expanded changelog, in the event shape
 * the tax engine reads. Author time zones let Orbit tell which city acted.
 */
function changelogEventsFrom(changelog) {
  const histories = (changelog && changelog.histories) || [];
  const events = [];
  for (const history of histories) {
    if (!history || !history.created) continue;
    const author = history.author || {};
    for (const item of history.items || []) {
      if (!item || (item.field !== 'status' && item.field !== 'assignee')) continue;
      events.push({
        at: history.created,
        type: item.field === 'status' ? 'status' : 'assign',
        actor: author.displayName || null,
        actorAccountId: author.accountId || null,
        actorTz: author.timeZone || null,
        from: item.fromString || null,
        to: item.field === 'status' ? item.toString || null : null,
        assignee: item.field === 'assignee' ? item.toString || null : null,
        label: item.field === 'status' ? `${item.fromString || '—'} → ${item.toString || '—'}` : `Assigned to ${item.toString || 'nobody'}`,
      });
    }
  }
  return events.sort((a, b) => new Date(a.at) - new Date(b.at));
}

function normalizeIssue(raw) {
  const fields = raw.fields || {};
  const comments = (fields.comment && fields.comment.comments) || raw.comments || [];
  return {
    key: raw.key,
    id: raw.id,
    summary: fields.summary || raw.summary || '',
    status: fields.status || raw.status,
    statusCategory:
      (fields.status && fields.status.statusCategory && fields.status.statusCategory.key) ||
      raw.statusCategory,
    assignee: fields.assignee
      ? {
          accountId: fields.assignee.accountId,
          displayName: fields.assignee.displayName,
          timeZone: fields.assignee.timeZone || null,
        }
      : null,
    updated: fields.updated || raw.updated,
    created: fields.created || raw.created,
    labels: fields.labels || raw.labels || [],
    description: fields.description || raw.description || null,
    issuetype: fields.issuetype || raw.issuetype,
    properties: raw.properties || fields.properties || {},
    taxHistory: (raw.properties && (raw.properties['orbit-tax-history'] && (raw.properties['orbit-tax-history'].value || raw.properties['orbit-tax-history']))) || null,
    components: (fields.components || raw.components || []).map((component) => ({
      name: component.name || component,
      lead: component.lead
        ? { accountId: component.lead.accountId, displayName: component.lead.displayName }
        : null,
    })),
    changelogEvents: changelogEventsFrom(raw.changelog),
    comments: comments.map((comment) => ({
      id: comment.id || null,
      body: comment.body,
      author: comment.author
        ? {
            accountId: comment.author.accountId,
            displayName: comment.author.displayName,
            timeZone: comment.author.timeZone || null,
          }
        : null,
      created: comment.created,
      updated: comment.updated,
    })),
  };
}

function commentsByIssueFrom(issues) {
  const map = {};
  for (const issue of issues) {
    map[issue.key] = issue.comments || [];
  }
  return map;
}

async function parseJson(response, what) {
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`${what} failed (${response.status}): ${text.slice(0, 400)}`);
  }
  return response.json();
}

async function searchProjectIssues(requestJira, route, projectKey) {
  const jql = projectSearchJql(projectKey);
  const search = (withChangelog) =>
    requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jql,
        maxResults: 50,
        fields: ISSUE_FIELDS,
        properties: ['orbit-tax-history'],
        ...(withChangelog ? { expand: 'changelog' } : {}),
      }),
    });
  let response = await search(true);
  // The changelog only sharpens Ghost Hours and live cost; never let it break the brief.
  if (!response.ok && response.status === 400) response = await search(false);
  const body = await parseJson(response, 'Jira search');
  const issues = (body.issues || []).map(normalizeIssue);
  const taxHistories = {};
  for (const issue of issues) {
    if (issue.taxHistory) taxHistories[issue.key] = issue.taxHistory;
  }
  return {
    issues,
    commentsByIssue: commentsByIssueFrom(issues),
    taxHistories,
  };
}

module.exports = {
  ISSUE_FIELDS,
  normalizeIssue,
  changelogEventsFrom,
  commentsByIssueFrom,
  searchProjectIssues,
};
