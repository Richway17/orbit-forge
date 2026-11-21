import React from 'react';

export default function ErrorBanner({ error, onDismiss }) {
  if (!error) return null;
  const message = typeof error === 'string' ? error : error.message;
  const details = typeof error === 'object' ? error.details : null;
  return (
    <div className="error-banner" role="alert">
      <p>{message}</p>
      {details ? (
        <details>
          <summary>Technical details</summary>
          <pre>{details}</pre>
        </details>
      ) : null}
      {onDismiss ? (
        <button type="button" className="btn" onClick={onDismiss}>
          Dismiss
        </button>
      ) : null}
    </div>
  );
}
