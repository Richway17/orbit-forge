import React from 'react';
import { openIssue } from '../lib/bridge';

export default function ReceiptCard({ receipt }) {
  if (!receipt) return null;
  const missed = receipt.nearMisses || [];

  return (
    <section className="receipt" aria-label="Weekly time-zone tax receipt">
      <header className="receipt-head">
        <div>
          <p className="receipt-kicker">Weekly receipt</p>
          <h2 className="receipt-title">Time-zone tax</h2>
          {receipt.cityPair ? <p className="receipt-pair">{receipt.cityPair}</p> : null}
        </div>
        <p className="receipt-period">{receipt.weekLabel}</p>
      </header>

      <div className="receipt-lines">
        <div className="receipt-line">
          <span className="receipt-label">Hours lost to the time-zone gap</span>
          <span className="receipt-amount is-lost num">{receipt.hoursLost}</span>
        </div>
        <div className="receipt-line">
          <span className="receipt-label">Hours Orbit saved overnight</span>
          <span className="receipt-amount is-saved num">{receipt.hoursSaved}</span>
        </div>
      </div>

      <p className="receipt-headline">{receipt.headline}</p>

      {missed.length ? (
        <div className="receipt-misses">
          <p className="receipt-misses-kicker">Near-misses</p>
          <ul>
            {missed.map((row) => (
              <li key={row.key}>
                <button type="button" className="key-btn" onClick={() => openIssue(row.key)}>
                  {row.key}
                </button>
                <span className="receipt-miss-copy">{row.copy}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {receipt.disclaimer ? <p className="receipt-disclaimer">{receipt.disclaimer}</p> : null}
    </section>
  );
}
