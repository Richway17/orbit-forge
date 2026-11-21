'use strict';

/**
 * Turn raw Jira / runtime errors into a short user-facing message
 * plus optional technical details (shown in a collapsible in the UI).
 */
function extractJiraMessage(text) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  const jsonStart = trimmed.indexOf('{');
  if (jsonStart === -1) return null;
  try {
    const parsed = JSON.parse(trimmed.slice(jsonStart));
    if (parsed.errors && typeof parsed.errors === 'object') {
      const parts = Object.entries(parsed.errors).map(([field, msg]) =>
        field ? `${field}: ${msg}` : String(msg)
      );
      if (parts.length) return parts.join(' ');
    }
    if (Array.isArray(parsed.errorMessages) && parsed.errorMessages.length) {
      return parsed.errorMessages.join(' ');
    }
    if (parsed.message) return String(parsed.message);
  } catch {
    return null;
  }
  return null;
}

function friendlyError(err, fallback = 'Something went wrong. Try again.') {
  const raw =
    (err && typeof err === 'object' && (err.message || err.error)) ||
    (typeof err === 'string' ? err : '') ||
    '';
  const details = raw ? String(raw) : '';
  const jira = extractJiraMessage(details);

  let message = fallback;
  const lower = details.toLowerCase();
  if (/sub-task|subtask|parent issue/i.test(details)) {
    message = 'Orbit could not create a demo ticket because Jira offered a sub-task type. Please retry — the seeder now skips sub-tasks.';
  } else if (/already seeded|already exists/i.test(details)) {
    message = 'The Lagos–SF demo is already in this project.';
  } else if (/no issue types/i.test(details)) {
    message = 'This project has no usable issue types (Task, Story, or Bug) for the demo.';
  } else if (/projectkey is required|no project key/i.test(details)) {
    message = 'Open Orbit from a Jira project so it knows which board to use.';
  } else if (/timed out|task timed out/i.test(details)) {
    message = 'That took a little too long. If you were loading the demo, the tickets may already be in the project — wait a moment and refresh.';
  } else if (/requestid/i.test(details)) {
    message = 'Jira could not finish that request in time. Refresh and try again.';
  } else if (jira) {
    message = 'Jira could not complete that request.';
  } else if (details && !details.trim().startsWith('{') && details.length < 180 && !/requestid/i.test(details)) {
    message = details;
  }

  return { message, details: details || undefined };
}

module.exports = { extractJiraMessage, friendlyError };
