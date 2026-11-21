'use strict';

const { asApp, route } = require('@forge/api');
const { kvs } = require('@forge/kvs');
const { searchProjectIssues } = require('./jira/client');
const { compileDueBriefs } = require('./brief/service');

function appClients() {
  const client = asApp();
  return {
    searchProjectIssues: (projectKey) =>
      searchProjectIssues(client.requestJira.bind(client), route, projectKey).then((result) => ({
        ...result,
        source: 'jira',
      })),
  };
}

/**
 * Hourly scheduled trigger. Runs without a user context, so this path uses
 * Jira REST as the app — never Teamwork Graph.
 */
async function compileDueBriefsHandler() {
  return compileDueBriefs({ kvs, clients: appClients(), now: new Date() });
}

module.exports = {
  compileDueBriefs: compileDueBriefsHandler,
};
