import React from 'react';
import { formatStamp } from '../lib/clock';

function verdictLabel(verdict) {
  if (verdict === 'flagged') return ' · Flagged';
  if (verdict === 'confirmed') return ' · Confirmed';
  return '';
}

export default function BatonButton({ baton, busy, onAccept, incoming }) {
  if (baton && baton.acceptedAt) {
    const when = formatStamp(baton.acceptedAt, incoming && incoming.timezone) || 'just now';
    return (
      <div className="btn-accepted" role="status">
        <span className="check" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2 6.2L4.8 9L10 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        Accepted {when}
        {verdictLabel(baton.verdict)}
      </div>
    );
  }
  return (
    <span className="baton-actions">
      <button type="button" className="btn btn-primary" onClick={() => onAccept && onAccept('confirmed')} disabled={busy}>
        {busy ? 'Accepting…' : 'Accept the baton'}
      </button>
      <button type="button" className="btn" onClick={() => onAccept && onAccept('flagged')} disabled={busy}>
        Flag handover
      </button>
    </span>
  );
}
