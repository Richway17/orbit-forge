'use strict';

const Resolver = require('@forge/resolver').default;
const { asUser, asApp, route } = require('@forge/api');
const { kvs } = require('@forge/kvs');
const { searchProjectIssues } = require('./jira/client');
const { seedHandoffDemo } = require('./jira/seed');
const { friendlyError } = require('./lib/errors');
const { projectFrom } = require('./lib/context');
const {
  loadShifts,
  saveShifts,
  loadBrief,
  compileBrief,
  getOrCompileBrief,
  issueRoleOnBrief,
  acceptBaton,
  backfillBatonWrites,
} = require('./brief/service');
const { batonKey } = require('./brief/baton');
const { askOvernight } = require('./questions/ask');
const { postHandoff } = require('./handoff/draft');
const { saveCostRate } = require('./handoff/cost');

const resolver = new Resolver();

function fail(err, fallback) {
  const fe = friendlyError(err, fallback);
  return { error: fe.message, details: fe.details };
}

function needProject(ctx) {
  if (ctx.projectKey) return null;
  if (ctx.projectKeyRejected) {
    return fail('Enter a valid Jira project key, for example SUN or ENG.', 'Enter a valid Jira project key, for example SUN or ENG.');
  }
  return fail('No project key in this context.', 'Open Orbit from a Jira project so it knows which board to use.');
}

function userClients() {
  const client = asUser();
  const requestJira = client.requestJira.bind(client);
  return {
    requestJira,
    route,
    searchProjectIssues: (projectKey) =>
      searchProjectIssues(requestJira, route, projectKey).then((result) => ({
        ...result,
        source: 'jira',
      })),
  };
}

function appClients() {
  const client = asApp();
  const requestJira = client.requestJira.bind(client);
  return {
    requestJira,
    route,
    searchProjectIssues: (projectKey) =>
      searchProjectIssues(requestJira, route, projectKey).then((result) => ({
        ...result,
        source: 'jira',
      })),
  };
}

resolver.define('getShifts', async () => {
  try {
    return await loadShifts(kvs);
  } catch (err) {
    return fail(err, 'Could not load shift hours.');
  }
});

resolver.define('saveShifts', async (req) => {
  try {
    const shifts = req && req.payload && req.payload.shifts;
    return await saveShifts(kvs, shifts);
  } catch (err) {
    return fail(err, 'Could not save shift hours.');
  }
});

resolver.define('getBrief', async (req) => {
  try {
    const ctx = projectFrom(req);
    const projectKey = ctx.projectKey;
    const missing = needProject(ctx);
    if (missing) return missing;
    const brief = await getOrCompileBrief({ kvs, projectKey, clients: userClients(), allowStale: true });
    if (brief && brief.baton && brief.baton.acceptedAt) {
      const client = asUser();
      await backfillBatonWrites({
        kvs,
        requestJira: client.requestJira.bind(client),
        route,
        projectKey,
        brief,
        acceptance: brief.baton,
        key: batonKey(projectKey, brief.outgoingShift && brief.outgoingShift.endedAt),
      });
    }
    return brief;
  } catch (err) {
    return fail(err, 'Could not load the Orbit brief.');
  }
});

resolver.define('refreshBrief', async (req) => {
  try {
    const ctx = projectFrom(req);
    const missing = needProject(ctx);
    if (missing) return missing;
    return await getOrCompileBrief({ kvs, projectKey: ctx.projectKey, clients: userClients() });
  } catch (err) {
    return fail(err, 'Could not refresh the Orbit brief.');
  }
});

resolver.define('closeShift', async (req) => {
  try {
    const ctx = projectFrom(req);
    const projectKey = ctx.projectKey;
    const missing = needProject(ctx);
    if (missing) return missing;
    return await compileBrief({ kvs, projectKey, clients: userClients(), source: 'jira' });
  } catch (err) {
    return fail(err, 'Could not close the shift and compile a brief.');
  }
});

resolver.define('seedDemo', async (req) => {
  const ctx = projectFrom(req);
  const projectKey = ctx.projectKey;
  const missing = needProject(ctx);
  if (missing) return missing;
  const client = asUser();
  const accountId = (req && req.context && req.context.accountId) || null;
  try {
    const seeded = await seedHandoffDemo(client.requestJira.bind(client), route, {
      projectKey,
      accountId,
    });
    console.log('Orbit demo seeded', JSON.stringify({ already: seeded.already, created: (seeded.created || []).length }));
    const brief = await compileBrief({ kvs, projectKey, clients: userClients(), source: 'jira' });
    console.log('Orbit brief compiled');
    return { already: seeded.already, seeded, brief };
  } catch (err) {
    console.error('Orbit seed failed', err);
    return fail(err, 'Could not seed the Lagos–San Francisco demo.');
  }
});

resolver.define('acceptBaton', async (req) => {
  const ctx = projectFrom(req);
  const projectKey = ctx.projectKey;
  const missing = needProject(ctx);
  if (missing) return missing;
  const client = asUser();
  const accountId = (req && req.context && req.context.accountId) || null;
  try {
    let brief = await loadBrief(kvs, projectKey);
    if (!brief) {
      brief = await getOrCompileBrief({ kvs, projectKey, clients: userClients() });
    }
    const payload = (req && req.payload) || {};
    const result = await acceptBaton({
      kvs,
      requestJira: client.requestJira.bind(client),
      route,
      projectKey,
      brief,
      accountId,
      verdict: payload.verdict || 'confirmed',
      reason: payload.reason || null,
    });
    return result;
  } catch (err) {
    console.error('Orbit accept baton failed', err);
    return fail(err, 'Could not accept the baton.');
  }
});


resolver.define('askOvernight', async (req) => {
  try {
    const ctx = projectFrom(req);
    const projectKey = ctx.projectKey;
    const missing = needProject(ctx);
    if (missing) return missing;
    const question = req && req.payload && req.payload.question;
    const brief = await getOrCompileBrief({ kvs, projectKey, clients: userClients() });
    const shifts = await loadShifts(kvs);
    const accountId = (req && req.context && req.context.accountId) || null;
    const result = await askOvernight({
      kvs,
      projectKey,
      question,
      brief,
      askedBy: accountId ? { accountId } : null,
      shifts,
      now: new Date(),
    });
    if (result.error) return fail(result.error, result.error);
    return result;
  } catch (err) {
    return fail(err, 'Could not ask that overnight question.');
  }
});

resolver.define('postHandoff', async (req) => {
  try {
    const ctx = projectFrom(req);
    const missing = needProject(ctx);
    if (missing) return missing;
    const payload = (req && req.payload) || {};
    const brief = await getOrCompileBrief({ kvs, projectKey: ctx.projectKey, clients: userClients() });
    const client = asUser();
    const posted = await postHandoff({
      kvs,
      requestJira: client.requestJira.bind(client),
      route,
      projectKey: ctx.projectKey,
      brief,
      text: payload.text,
      issueKeys: payload.issueKeys,
      via: 'orbit',
    });
    return { posted };
  } catch (err) {
    return fail(err, 'Could not post the handoff note.');
  }
});

resolver.define('saveCostRate', async (req) => {
  try {
    const rate = await saveCostRate(kvs, req && req.payload && req.payload.rate);
    return { rate };
  } catch (err) {
    return fail(err, 'Could not save the hourly rate.');
  }
});

resolver.define('getIssueRelay', async (req) => {
  try {
    const ctx = projectFrom(req);
    const { projectKey, issueKey } = ctx;
    if (!issueKey) {
      if (ctx.issueKeyRejected) return fail('Enter a valid Jira issue key, for example SUN-8.', 'Enter a valid Jira issue key, for example SUN-8.');
      return fail('No issue key in this context.', 'Open Orbit from a Jira issue.');
    }
    let brief = projectKey ? await loadBrief(kvs, projectKey) : null;
    if (!brief && projectKey) {
      brief = await getOrCompileBrief({ kvs, projectKey, clients: userClients() });
    }
    return {
      issueKey,
      projectKey,
      brief,
      role: issueRoleOnBrief(brief, issueKey),
    };
  } catch (err) {
    return fail(err, 'Could not load this issue’s place on Orbit.');
  }
});

module.exports = {
  handler: resolver.getDefinitions(),
  projectFrom,
  userClients,
  appClients,
  fail,
};
