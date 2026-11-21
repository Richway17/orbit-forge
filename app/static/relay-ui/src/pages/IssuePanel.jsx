import React, { useEffect, useState } from 'react';
import { invoke, asError } from '../lib/bridge';
import ErrorBanner from '../components/ErrorBanner';
import orbitMark from '../assets/orbit.svg';
import { TicketTax } from '../components/TaxMeter';

export default function IssuePanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    invoke('getIssueRelay')
      .then((result) => {
        if (cancelled) return;
        const err = asError(result, 'Could not load this issue’s place on Orbit.');
        if (err) setError(err);
        else setData(result);
      })
      .catch((err) => {
        if (!cancelled) setError(asError({ error: err && err.message }, 'Could not load this issue’s place on Orbit.'));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data && !error) return <div className="loading">Checking tonight’s Orbit…</div>;

  const role = (data && data.role) || { role: 'none', label: 'Not on tonight’s Orbit', reason: '' };
  const baton = data && data.brief && data.brief.baton;
  const isBlocked = role.role === 'blocker';

  return (
    <div className="app panel">
      <ErrorBanner error={error} />
      <div className="role-card">
        <p className="role-kicker">
          <img src={orbitMark} alt="" width="20" height="20" />
          Orbit
        </p>
        <h1>{role.label || 'Not on tonight’s Orbit'}</h1>
        <p>{role.reason}</p>
        {isBlocked ? <p className="tag tag-blocked">Aged blocker</p> : null}
        {baton && baton.acceptedAt ? (
          <p>Baton accepted{baton.acceptedBy && baton.acceptedBy.displayName ? ` by ${baton.acceptedBy.displayName}` : ''}.</p>
        ) : null}
        <TicketTax
          ticket={data && data.brief && data.brief.timeZoneTax && (data.brief.timeZoneTax.tickets || []).find((row) => row.key === (data.issueKey))}
          disclaimer={data && data.brief && data.brief.timeZoneTax && data.brief.timeZoneTax.disclaimer}
          now={new Date()}
        />
      </div>
    </div>
  );
}
