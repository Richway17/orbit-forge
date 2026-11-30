import React, { useState } from 'react';

export default function Disclosure({ title, summary, tone, defaultOpen = false, children, aside }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`disc${open ? ' is-open' : ''}`}>
      <div className="disc-row">
        <button type="button" className="disc-head" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <span className="disc-chev" aria-hidden="true">{open ? '−' : '+'}</span>
          <span className="disc-title">{title}</span>
          {summary ? <span className={`disc-summary${tone ? ` is-${tone}` : ''}`}>{summary}</span> : null}
        </button>
        {aside ? <div className="disc-aside">{aside}</div> : null}
      </div>
      {open ? <div className="disc-body">{children}</div> : null}
    </section>
  );
}
