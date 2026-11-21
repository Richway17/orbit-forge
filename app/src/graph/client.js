'use strict';

const { SPACE_WORK_ITEMS, projectSpaceAri } = require('./queries');

function edgesOf(data, field) {
  const conn = data && data[field];
  return (conn && conn.edges) || [];
}

/**
 * Best-effort Graph fetch. Returns null on any failure so the caller can
 * fall back to Jira REST. Graph must be called as the current user.
 */
async function fetchSpaceWorkItems(requestTeamworkGraph, { cloudId, projectId }) {
  if (!cloudId || !projectId || !requestTeamworkGraph) return null;
  const spaceAri = projectSpaceAri(cloudId, projectId);
  const result = await requestTeamworkGraph(SPACE_WORK_ITEMS, { spaceAri });
  if (result && Array.isArray(result.errors) && result.errors.length) {
    throw new Error(result.errors.map((err) => err.message || String(err)).join('; '));
  }
  const nodes = edgesOf(result && result.data, 'jiraSpaceWorkItems').map((edge) => edge.node);
  return nodes.filter(Boolean);
}

module.exports = {
  fetchSpaceWorkItems,
};
