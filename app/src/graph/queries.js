'use strict';

/**
 * Official curated Teamwork Graph queries.
 * New apps cannot send raw Cypher; these fields need no registration.
 * `first` is capped at 25.
 *
 * Space ARI for a Jira project is typically:
 *   ari:cloud:jira:${cloudId}:project/${projectId}
 * Confirm against the live site after provision if a query returns empty.
 */

const SPACE_WORK_ITEMS = `
query Relay_JiraSpaceWorkItems($spaceAri: ID!) {
  jiraSpaceWorkItems(spaceAri: $spaceAri, first: 25) {
    edges {
      node {
        ... on JiraWorkItem {
          id
          title
        }
      }
    }
  }
}
`;

const WORK_ITEM_COMMENTS = `
query Relay_JiraWorkItemComments($id: ID!, $since: String!) {
  jiraWorkItemComments(id: $id, since: $since, first: 25) {
    edges {
      node {
        __typename
      }
    }
  }
}
`;

const LINKED_PULL_REQUESTS = `
query Relay_LinkedPullRequests($id: ID!) {
  jiraWorkItemLinkedExternalPullRequests(id: $id, first: 25) {
    edges {
      node {
        __typename
      }
    }
  }
}
`;

function projectSpaceAri(cloudId, projectId) {
  return `ari:cloud:jira:${cloudId}:project/${projectId}`;
}

function userAri(accountId) {
  return `ari:cloud:identity::user/${accountId}`;
}

function workItemAri(cloudId, issueId) {
  return `ari:cloud:jira:${cloudId}:issue/${issueId}`;
}

module.exports = {
  SPACE_WORK_ITEMS,
  WORK_ITEM_COMMENTS,
  LINKED_PULL_REQUESTS,
  projectSpaceAri,
  userAri,
  workItemAri,
};
