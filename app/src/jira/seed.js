'use strict';

/**
 * Seed a Lagos → San Francisco handoff project with almost-done work,
 * locked decisions, aged blockers, and a quiet To Do that should stay
 * off the brief. Cannot backdate Jira's updated field, so blockers use
 * the relay-aged label.
 *
 * Idempotent: each ticket is tagged relay-demo + relay-slug-<slug>.
 * Sub-task types are never chosen (the first seed failed because
 * /task/i matched "Sub-task").
 */

const { chooseIssueType, typesFromCreatemeta, slugLabel } = require('./issueTypes');
const { adfDoc, parseJson, addIssueComment, setIssueProperty, updateIssueFields, updateIssueComment } = require('./write');
const { adfToText } = require('../brief/decisions');
const { blockedSinceStamp, blockedSinceHoursAgo, BLOCKED_SINCE_RE } = require('../brief/blockedSince');
const { buildDemoTaxHistory, TAX_PROPERTY } = require('../tax/demo');
const { historyFromSearchIssue } = require('../tax/history');
const { containsRelay, replaceRelayBranding } = require('../lib/branding');

const DEMO_LABEL = 'relay-demo';

const DEMO_ISSUES = [
  {
    slug: 'almost-review',
    summary: 'Caption renderer polish',
    description:
      'Tolu (Lagos) almost finished this before 18:00. Alex in San Francisco should merge it, not restart it.',
    labels: ['relay-finish'],
    preferStatus: ['In Review', 'Review', 'In Progress'],
    comment:
      'Tolu: Ready for Alex to merge when San Francisco starts. Do not restart this work — it is almost done.',
    assignTo: 'current',
  },
  {
    slug: 'almost-progress',
    summary: 'Typography tokens',
    description:
      'Tolu marked this for handoff. The type scale is close; Alex should finish the last tokens.',
    labels: ['relay-finish'],
    preferStatus: ['In Progress'],
    comment: 'Tolu: Almost there. Please finish these typography tokens first thing in San Francisco.',
    assignTo: 'current',
  },
  {
    slug: 'almost-queue',
    summary: 'Webhook retry queue',
    description:
      'Retry backoff is written. Lagos ran out of time on the last test. San Francisco should land it.',
    labels: ['relay-finish'],
    preferStatus: ['In Review', 'Review', 'In Progress'],
    comment: 'Tolu: Queue is wired. One test left — please finish this, do not rewrite the retry policy.',
    assignTo: 'current',
  },
  {
    slug: 'almost-auth',
    summary: 'Session timeout copy',
    description:
      'The timeout logic is done. The empty-state copy still needs a pass from the incoming shift.',
    labels: ['relay-finish'],
    preferStatus: ['In Progress'],
    comment: 'Tolu: Logic is in. Need Alex to write the timeout copy and close this out.',
    assignTo: 'current',
  },
  {
    slug: 'decision-api',
    summary: 'Pick an API version',
    description: 'A version decision was already made on the Lagos shift. Do not reopen it.',
    labels: ['do-not-reopen'],
    preferStatus: ['To Do', 'Open'],
    comment: 'Decision: we are staying on API v2 — do not reopen.',
    assignTo: 'current',
  },
  {
    slug: 'decision-theme',
    summary: 'Keep the dark brief theme',
    description:
      'Orbit stays on the dark brief, even when Jira is in light mode. This is a locked product decision.',
    labels: ['do-not-reopen'],
    preferStatus: ['To Do', 'Open'],
    comment: 'Decision: the Orbit brief stays dark in both Jira themes — do not reopen.',
    assignTo: 'current',
  },
  {
    slug: 'blocker-copy',
    summary: 'Waiting on copy from the client',
    description:
      'This has been stuck across the shift boundary. Alex should unstick it or ping Tolu when Lagos wakes.',
    labels: ['blocked', 'relay-aged'],
    preferStatus: ['Blocked', 'In Progress'],
    comment:
      'Blocked on client copy since lunch in Lagos. Needs a decision from Alex or a ping back to Tolu.',
    aged: true,
    assignTo: 'current',
  },
  {
    slug: 'blocker-certs',
    summary: 'Staging certificate expired',
    description:
      'Staging has been failing TLS checks since yesterday. Flagged so it does not hide under new work.',
    labels: ['blocked', 'relay-aged'],
    preferStatus: ['Blocked', 'In Progress'],
    comment: 'Blocked: staging cert expired. Please renew or escalate — this aged overnight.',
    aged: true,
    assignTo: 'current',
  },
  {
    slug: 'quiet',
    summary: 'A brand new idea',
    description: 'This is only a thought. It should not appear on Finish these.',
    labels: [],
    preferStatus: ['To Do', 'Open'],
    comment: null,
    assignTo: null,
  },
];


function textOf(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return adfToText(value);
}


function applyOrbitBrandingToValue(value, seen) {
  if (value == null) return value;
  if (typeof value === 'string') return replaceRelayBranding(value);
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return value;
  const seenSet = seen || new WeakSet();
  if (seenSet.has(value)) return value;
  seenSet.add(value);
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      value[i] = applyOrbitBrandingToValue(value[i], seenSet);
    }
    return value;
  }
  for (const key of Object.keys(value)) {
    value[key] = applyOrbitBrandingToValue(value[key], seenSet);
  }
  return value;
}

/** In-memory rewrite so assembleBrief sees Orbit copy even if Jira sync lags. */
function applyOrbitBrandingToFetched(fetched) {
  if (!fetched) return fetched;
  applyOrbitBrandingToValue(fetched.issues);
  applyOrbitBrandingToValue(fetched.commentsByIssue);
  return fetched;
}

function commentsNeedSync(comments) {
  return (comments || []).some((comment) => containsRelay(textOf(comment.body)));
}

function nextCommentBody(raw, spec) {
  const text = textOf(raw);
  if (!containsRelay(text)) return null;
  if (spec && spec.comment && /brief stays dark/i.test(text)) {
    const stamp = text.match(BLOCKED_SINCE_RE);
    return stamp ? `${spec.comment}\n${stamp[0]}` : spec.comment;
  }
  return replaceRelayBranding(text);
}

async function fetchIssueCopy(requestJira, route, issueKey) {
  const response = await requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description,comment`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const body = await parseJson(response, `read ${issueKey}`);
  const fields = body.fields || {};
  let comments = (fields.comment && fields.comment.comments) || [];
  // Jira issue search (and sometimes GET issue) returns a truncated
  // comment list. Always load the full thread before rewriting copy.
  try {
    const listed = await requestJira(route`/rest/api/3/issue/${issueKey}/comment?maxResults=100`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const commentBody = await parseJson(listed, `comments ${issueKey}`);
    comments = commentBody.comments || commentBody.values || comments;
  } catch (err) {
    // Keep the comments already on the issue payload.
  }
  return {
    key: body.key || issueKey,
    summary: fields.summary || '',
    description: fields.description,
    comments: comments.map((comment) => ({
      id: comment.id,
      body: comment.body,
    })),
  };
}

/**
 * Rewrite leftover "Relay" branding on already-seeded demo tickets.
 * Idempotent: no write when the copy is already Orbit.
 */
async function syncDemoIssueCopy(requestJira, route, issues) {
  const updated = [];
  if (!requestJira || !route) return updated;
  for (const row of issues || []) {
    if (!row || !row.key) continue;
    const spec = DEMO_ISSUES.find((item) => item.slug === row.slug) || null;
    try {
      // Always re-read the live issue. Search payloads omit older comments,
      // which is how the SUN-6 "Relay brief" decision comment was missed.
      const current = await fetchIssueCopy(requestJira, route, row.key);
      const fields = {};
      const descText = textOf(current.description);
      if (spec && current.summary && current.summary !== spec.summary && containsRelay(current.summary)) {
        fields.summary = spec.summary;
      } else if (containsRelay(current.summary || '')) {
        fields.summary = replaceRelayBranding(current.summary);
      }
      if (containsRelay(descText)) {
        fields.description = adfDoc(spec && spec.description ? spec.description : replaceRelayBranding(descText));
      }
      if (Object.keys(fields).length) {
        await updateIssueFields(requestJira, route, row.key, fields);
      }
      const comments = current.comments || [];
      for (const comment of comments) {
        if (!comment || !comment.id) continue;
        const next = nextCommentBody(comment.body, spec);
        if (!next) continue;
        await updateIssueComment(requestJira, route, row.key, comment.id, next);
      }
      if (Object.keys(fields).length || commentsNeedSync(comments)) updated.push(row.key);
    } catch (err) {
      console.log(JSON.stringify({ event: 'orbit.syncDemoCopyFailed', key: row.key, error: err && err.message }));
    }
  }
  return updated;
}

async function listIssueTypes(requestJira, route, projectKey) {
  const response = await requestJira(
    route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`,
    { method: 'GET', headers: { Accept: 'application/json' } }
  );
  if (response.status === 404) {
    const legacy = await requestJira(
      route`/rest/api/3/issue/createmeta?projectKeys=${projectKey}&expand=projects.issuetypes`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    const body = await parseJson(legacy, 'createmeta');
    return typesFromCreatemeta(body);
  }
  const body = await parseJson(response, 'createmeta issuetypes');
  return typesFromCreatemeta(body);
}

async function firstIssueType(requestJira, route, projectKey) {
  const types = await listIssueTypes(requestJira, route, projectKey);
  return chooseIssueType(types);
}

async function createIssue(requestJira, route, { projectKey, issuetypeId, summary, description, labels, accountId }) {
  const fields = {
    project: { key: projectKey },
    issuetype: { id: issuetypeId },
    summary,
    labels,
    description: adfDoc(description),
  };
  if (accountId) fields.assignee = { accountId };
  const response = await requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  return parseJson(response, `create ${summary}`);
}

async function transitionToward(requestJira, route, issueKey, preferStatus) {
  if (!preferStatus || !preferStatus.length) return null;
  const response = await requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const body = await parseJson(response, `transitions ${issueKey}`);
  const transitions = body.transitions || [];
  const wanted = preferStatus.map((name) => name.toLowerCase());
  const match = transitions.find(
    (tr) =>
      wanted.includes(String(tr.name).toLowerCase()) ||
      (tr.to && wanted.includes(String(tr.to.name).toLowerCase()))
  );
  if (!match) return null;
  const move = await requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ transition: { id: match.id } }),
  });
  if (!move.ok) {
    const text = await move.text();
    throw new Error(`transition ${issueKey} failed (${move.status}): ${text.slice(0, 400)}`);
  }
  return match.name;
}

function slugFromLabels(labels) {
  const list = labels || [];
  const hit = list.find((label) => String(label).startsWith('relay-slug-'));
  return hit ? String(hit).slice('relay-slug-'.length) : null;
}

async function listDemoIssues(requestJira, route, projectKey) {
  const response = await requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jql: `project = ${projectKey} AND labels = "${DEMO_LABEL}"`,
      maxResults: 50,
      fields: ['summary', 'labels'],
    }),
  });
  if (!response.ok) return [];
  const body = await response.json();
  return (body.issues || []).map((issue) => ({
    key: issue.key,
    summary: issue.fields && issue.fields.summary,
    labels: (issue.fields && issue.fields.labels) || [],
    slug: slugFromLabels((issue.fields && issue.fields.labels) || []),
  }));
}

async function alreadySeeded(requestJira, route, projectKey) {
  const existing = await listDemoIssues(requestJira, route, projectKey);
  const have = new Set(existing.map((issue) => issue.slug).filter(Boolean));
  return DEMO_ISSUES.every((spec) => have.has(spec.slug));
}

async function bulkCreateIssues(requestJira, route, issueUpdates) {
  if (!issueUpdates.length) return [];
  const response = await requestJira(route`/rest/api/3/issue/bulk`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ issueUpdates }),
  });
  if (!response.ok) {
    const text = await response.text();
    console.log(JSON.stringify({ event: 'relay.bulkCreateFallback', status: response.status, text: text.slice(0, 200) }));
    return null;
  }
  const body = await response.json();
  return body.issues || body.values || [];
}


async function issueHasBlockedSince(requestJira, route, issueKey) {
  const response = await requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) return false;
  const body = await response.json();
  const comments = body.comments || body.values || [];
  return comments.some((comment) => {
    const raw = typeof comment.body === 'string' ? comment.body : JSON.stringify(comment.body || '');
    return BLOCKED_SINCE_RE.test(raw);
  });
}

async function ensureBlockedSince(requestJira, route, issueKey, now = new Date()) {
  if (await issueHasBlockedSince(requestJira, route, issueKey)) return false;
  const stamp = blockedSinceStamp(blockedSinceHoursAgo(now, 14));
  await addIssueComment(requestJira, route, issueKey, stamp);
  return true;
}

function withBlockedSince(comment, now = new Date()) {
  const stamp = blockedSinceStamp(blockedSinceHoursAgo(now, 14));
  if (comment && BLOCKED_SINCE_RE.test(comment)) return comment;
  return comment ? `${comment}\n${stamp}` : stamp;
}


function ymdLagos(now) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

async function ensureDemoTaxHistories(requestJira, route, issues, now = new Date()) {
  const histories = {};
  const jobs = [];
  for (const issue of issues || []) {
    if (!issue || !issue.key) continue;
    const slug = issue.slug || slugFromLabels(issue.labels);
    if (!slug) continue;
    const existing = issue.taxHistory || historyFromSearchIssue(issue);
    // Restamp once per Lagos day so a demo opened next week still reads as last night, not as a week of growing tax.
    if (existing && existing.source === 'demo' && Array.isArray(existing.events) && existing.events.length && existing.generatedFor === ymdLagos(now)) {
      histories[issue.key] = existing;
      continue;
    }
    const history = buildDemoTaxHistory(slug, now);
    histories[issue.key] = history;
    jobs.push(
      setIssueProperty(requestJira, route, issue.key, TAX_PROPERTY, history).catch((err) => {
        console.log(JSON.stringify({ event: 'orbit.taxStampFailed', key: issue.key, error: err && err.message }));
      })
    );
  }
  await Promise.all(jobs);
  return histories;
}

async function seedHandoffDemo(requestJira, route, { projectKey, accountId }) {
  if (!projectKey) throw new Error('projectKey is required');
  const existing = await listDemoIssues(requestJira, route, projectKey);
  const have = new Map();
  for (const issue of existing) {
    if (issue.slug) have.set(issue.slug, issue);
  }
  const reused = DEMO_ISSUES.filter((spec) => have.has(spec.slug)).map((spec) => ({
    key: have.get(spec.slug).key,
    summary: spec.summary,
    slug: spec.slug,
    reused: true,
  }));
  const missing = DEMO_ISSUES.filter((spec) => !have.has(spec.slug));
  if (!missing.length) {
    await Promise.all(
      reused
        .filter((row) => DEMO_ISSUES.find((spec) => spec.slug === row.slug && spec.aged))
        .map((row) => ensureBlockedSince(requestJira, route, row.key).catch(() => false))
    );
    await ensureDemoTaxHistories(requestJira, route, reused);
    const copy = await syncDemoIssueCopy(requestJira, route, reused);
    return {
      projectKey,
      issueType: null,
      issues: reused,
      created: [],
      reused,
      already: true,
      updatedCopy: copy,
    };
  }

  const issuetype = await firstIssueType(requestJira, route, projectKey);
  const updates = missing.map((spec) => {
    const fields = {
      project: { key: projectKey },
      issuetype: { id: issuetype.id },
      summary: spec.summary,
      labels: Array.from(new Set([DEMO_LABEL, slugLabel(spec.slug), ...(spec.labels || [])])),
      description: adfDoc(spec.description),
    };
    if (accountId && spec.assignTo) fields.assignee = { accountId };
    return { fields };
  });

  let createdRaw = await bulkCreateIssues(requestJira, route, updates);
  if (!createdRaw) {
    createdRaw = await Promise.all(
      updates.map(async (update, index) => {
        const issue = await createIssue(requestJira, route, {
          projectKey,
          issuetypeId: issuetype.id,
          summary: missing[index].summary,
          description: missing[index].description,
          labels: update.fields.labels,
          accountId: update.fields.assignee && update.fields.assignee.accountId,
        });
        return issue;
      })
    );
  }

  const created = [];
  const commentJobs = [];
  createdRaw.forEach((issue, index) => {
    const spec = missing[index];
    if (!issue || !issue.key || !spec) return;
    created.push({ key: issue.key, summary: spec.summary, slug: spec.slug });
    const body = spec.aged ? withBlockedSince(spec.comment) : spec.comment;
    if (body) {
      commentJobs.push(
        addIssueComment(requestJira, route, issue.key, body).catch((err) => {
          console.log(JSON.stringify({ event: 'relay.seedCommentFailed', key: issue.key, error: err && err.message }));
        })
      );
    }
  });
  await Promise.all(commentJobs);
  await Promise.all(
    reused
      .filter((row) => DEMO_ISSUES.find((spec) => spec.slug === row.slug && spec.aged))
      .map((row) => ensureBlockedSince(requestJira, route, row.key).catch(() => false))
  );
  await ensureDemoTaxHistories(requestJira, route, [...reused, ...created]);
  const copy = await syncDemoIssueCopy(requestJira, route, reused);

  return {
    projectKey,
    issueType: issuetype.name,
    issues: [...reused, ...created],
    created,
    reused,
    already: created.length === 0,
    updatedCopy: copy,
  };
}

module.exports = {
  withBlockedSince,
  DEMO_ISSUES,
  DEMO_LABEL,
  seedHandoffDemo,
  alreadySeeded,
  listDemoIssues,
  firstIssueType,
  chooseIssueType,
  slugLabel,
  slugFromLabels,
  ensureDemoTaxHistories,
  replaceRelayBranding,
  containsRelay,
  syncDemoIssueCopy,
  nextCommentBody,
  textOf,
  applyOrbitBrandingToValue,
  applyOrbitBrandingToFetched,
};
