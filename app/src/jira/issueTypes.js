'use strict';

/**
 * Pick a standard parent issue type. "Sub-task" must never be chosen —
 * its name matches /task/i, which is what broke the first seed on SUN.
 */
function isSubtaskType(type) {
  if (!type) return true;
  if (type.subtask === true || type.hierarchyLevel === -1) return true;
  const name = String(type.name || '').toLowerCase().replace(/\s+/g, ' ').trim();
  return (
    name.includes('sub-task') ||
    name.includes('subtask') ||
    name === 'sub task' ||
    name.endsWith(' sub-task')
  );
}

function chooseIssueType(types) {
  const list = Array.isArray(types) ? types : [];
  const usable = list.filter((type) => !isSubtaskType(type));
  if (!usable.length) {
    throw new Error('No usable issue types (Task, Story, or Bug) on this project.');
  }
  const prefer = ['task', 'story', 'bug'];
  for (const name of prefer) {
    const hit = usable.find((type) => String(type.name).toLowerCase().trim() === name);
    if (hit) return hit;
  }
  return usable[0];
}

function typesFromCreatemeta(body) {
  if (!body) return [];
  if (Array.isArray(body.issueTypes)) return body.issueTypes;
  if (Array.isArray(body.values)) return body.values;
  if (Array.isArray(body.projects) && body.projects[0] && body.projects[0].issuetypes) {
    return body.projects[0].issuetypes;
  }
  return [];
}

function slugLabel(slug) {
  return `relay-slug-${slug}`;
}

module.exports = {
  isSubtaskType,
  chooseIssueType,
  typesFromCreatemeta,
  slugLabel,
};
