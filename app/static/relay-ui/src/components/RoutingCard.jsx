import React from 'react';
import { openIssue } from '../lib/bridge';

export default function RoutingCard({ routing }) {
  if (!routing || !(routing.items || []).length) return null;
  return (
    <section className="routing-card" aria-label="Awake and knows">
      <div className="routing-hero">
        <p className="routing-kicker">Awake and knows</p>
        <h2 className="routing-title">{routing.headline}</h2>
        <p className="routing-sub">People who have context from Jira and are on shift now — or the next person who will be.</p>
      </div>
      <ul className="routing-list">
        {(routing.items || []).map((item) => (
          <li className="routing-item" key={item.id || item.key}>
            <div className="routing-item-head">
              {item.key ? (
                <button type="button" className="key-btn" onClick={() => openIssue(item.key)}>
                  {item.key}
                </button>
              ) : (
                <span className="routing-kind">Question</span>
              )}
              <div className="routing-summary">{item.summary}</div>
            </div>
            {item.suggestion ? (
              <p className={`routing-ask is-${item.suggestion.state}`}>{item.suggestion.copy}</p>
            ) : null}
          </li>
        ))}
      </ul>
      {routing.disclaimer ? <p className="routing-disclaimer">{routing.disclaimer}</p> : null}
    </section>
  );
}
