import React, { useState } from 'react';
import { openIssue } from '../lib/bridge';

function Citation({ citation }) {
  if (citation.key) {
    return (
      <button type="button" className="key-btn cite-key" onClick={() => openIssue(citation.key)}>
        {citation.key}
      </button>
    );
  }
  if (citation.url) {
    return (
      <a className="cite-key" href={citation.url} target="_blank" rel="noreferrer">
        {citation.summary || 'Page'}
      </a>
    );
  }
  return null;
}

export default function OvernightCard({ overnight, busy, onAsk, routing }) {
  const [text, setText] = useState('');
  if (!overnight && !onAsk) return null;

  const questions = (overnight && overnight.questions) || [];
  const answered = questions.filter((item) => item.status === 'answered');
  const queued = questions.filter((item) => item.status === 'queued');
  const waitingFor = (overnight && overnight.waitingFor) || 'the other city';

  function submit(event) {
    event.preventDefault();
    if (!text.trim() || !onAsk) return;
    onAsk(text.trim());
    setText('');
  }

  return (
    <section className="overnight-card" aria-label="Overnight answers">
      <div className="overnight-hero">
        <div className="overnight-kicker">Overnight answers</div>
        <p className="overnight-headline">{(overnight && overnight.headline) || 'Ask a question the other city would otherwise wait a night to answer.'}</p>
      </div>

      {answered.length ? (
        <ul className="overnight-list">
          {answered.map((item) => (
            <li className="overnight-item" key={item.id}>
              <p className="overnight-q">{item.question}</p>
              <p className="overnight-a">{item.answer}</p>
              {item.citations && item.citations.length ? (
                <div className="overnight-cites">
                  {item.citations.map((citation, index) => (
                    <Citation citation={citation} key={citation.key || citation.url || index} />
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {queued.length ? (
        <div className="overnight-queue">
          <div className="overnight-kicker">Waiting for {waitingFor} morning</div>
          <ul className="overnight-list">
            {queued.map((item) => (
              <li className="overnight-item is-queued" key={item.id}>
                <p className="overnight-q">{item.question}</p>
                <p className="overnight-meta">Queued for {item.waitingFor || waitingFor} morning{item.askedBy && item.askedBy.displayName ? ` · asked by ${item.askedBy.displayName}` : ''}.</p>
                {((routing && routing.items) || []).filter((row) => row.kind === 'question' && row.summary === item.question && row.suggestion).map((row) => (
                  <p className={`routing-ask is-${row.suggestion.state}`} key={row.id}>{row.suggestion.copy}</p>
                ))}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {onAsk ? (
        <form className="overnight-form" onSubmit={submit}>
          <label className="sr-only" htmlFor="orbit-ask">
            Ask a question for the other city
          </label>
          <input
            id="orbit-ask"
            className="overnight-input"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Ask something you’d otherwise wait overnight for…"
            maxLength={500}
            disabled={Boolean(busy)}
          />
          <button type="submit" className="btn" disabled={Boolean(busy) || !text.trim()}>
            {busy === 'ask' ? 'Asking…' : 'Ask Orbit'}
          </button>
        </form>
      ) : null}
    </section>
  );
}
