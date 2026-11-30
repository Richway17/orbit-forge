'use strict';

const { requireIssueKey, requirePropertyKey, requireProjectKey } = require('../lib/validate');

function adfDoc(text) {
  const lines = String(text).split('\n').filter((line) => line.trim().length);
  return {
    type: 'doc',
    version: 1,
    content: (lines.length ? lines : [String(text)]).map((line) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: line }],
    })),
  };
}

async function parseJson(response, what) {
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${what} failed (${response.status}): ${text.slice(0, 400)}`);
  }
  return text ? JSON.parse(text) : {};
}

async function addIssueComment(requestJira, route, issueKey, text) {
  issueKey = requireIssueKey(issueKey);
  const response = await requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ body: adfDoc(text) }),
  });
  return parseJson(response, `comment ${issueKey}`);
}

async function setIssueProperty(requestJira, route, issueKey, propertyKey, value) {
  issueKey = requireIssueKey(issueKey);
  propertyKey = requirePropertyKey(propertyKey);
  const response = await requestJira(
    route`/rest/api/3/issue/${issueKey}/properties/${propertyKey}`,
    {
      method: 'PUT',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(value),
    }
  );
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`set property ${issueKey} failed (${response.status}): ${text.slice(0, 400)}`);
  }
  return true;
}

async function getMyself(requestJira, route) {
  const response = await requestJira(route`/rest/api/3/myself`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  return parseJson(response, 'myself');
}

async function searchAssignable(requestJira, route, projectKey) {
  projectKey = requireProjectKey(projectKey);
  const response = await requestJira(
    route`/rest/api/3/user/assignable/search?project=${projectKey}&maxResults=20`,
    { method: 'GET', headers: { Accept: 'application/json' } }
  );
  if (!response.ok) return [];
  const body = await response.json();
  return Array.isArray(body) ? body : [];
}


async function updateIssueFields(requestJira, route, issueKey, fields) {
  issueKey = requireIssueKey(issueKey);
  if (!fields || !Object.keys(fields).length) return false;
  const response = await requestJira(
    route`/rest/api/3/issue/${issueKey}?notifyUsers=false`,
    {
      method: 'PUT',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    }
  );
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`update ${issueKey} failed (${response.status}): ${text.slice(0, 400)}`);
  }
  return true;
}

async function updateIssueComment(requestJira, route, issueKey, commentId, text) {
  issueKey = requireIssueKey(issueKey);
  if (!commentId) throw new Error('commentId is required');
  const response = await requestJira(
    route`/rest/api/3/issue/${issueKey}/comment/${commentId}`,
    {
      method: 'PUT',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: adfDoc(text) }),
    }
  );
  return parseJson(response, `update comment ${issueKey}`);
}

module.exports = {
  adfDoc,
  parseJson,
  addIssueComment,
  setIssueProperty,
  updateIssueFields,
  updateIssueComment,
  getMyself,
  searchAssignable,
};
