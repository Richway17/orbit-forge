import { invoke, router, view } from '@forge/bridge';

export { invoke, router, view };

export function openIssue(key) {
  if (!key) return;
  router.open(`/browse/${key}`);
}

export function asError(result, fallback) {
  if (!result) return { message: fallback || 'Something went wrong.' };
  const raw =
    (result.error && typeof result.error === 'object' && (result.error.message || result.error.error)) ||
    (typeof result.error === 'string' ? result.error : '') ||
    (result && result.message) ||
    '';
  const details =
    (result.error && typeof result.error === 'object' && result.error.details) ||
    result.details ||
    (raw ? String(raw) : undefined);
  const text = String(raw || details || '');
  if (!text && !result.error) return null;

  let message = fallback || 'Something went wrong. Try again.';
  if (/timed out|task timed out/i.test(text)) {
    message =
      'That took a little too long. If you were loading the demo, the tickets may already be in the project — wait a moment and refresh.';
  } else if (/requestid/i.test(text)) {
    message = 'Jira could not finish that request in time. Refresh and try again.';
  } else if (result.error && typeof result.error === 'object' && result.error.message) {
    message = result.error.message;
  } else if (typeof result.error === 'string' && !/requestid|timed out/i.test(result.error)) {
    message = result.error;
  }
  return { message, details };
}
