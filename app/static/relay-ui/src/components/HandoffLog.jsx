import React, { useState } from 'react';
import { formatStamp } from '../lib/clock';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/** HTML that pastes into the Confluence editor as a heading + table. No Confluence scopes needed. */
export function confluenceHtml(log, projectKey) {
  const rows = log
    .map(
      (e) =>
        `<tr><td>${esc(e.postedAt.slice(0, 16).replace('T', ' '))} UTC</td><td>${esc(e.from || '')} → ${esc(e.to || '')}</td><td>${esc(
          (e.postedTo || []).join(', '),
        )}</td><td>${e.waitedHours == null ? '' : esc(Math.round(e.waitedHours))}</td><td>${esc(e.text).replace(/\n/g, '<br/>')}</td></tr>`,
    )
    .join('');
  return `<h2>Orbit handoff log — ${esc(projectKey || '')}</h2><table><thead><tr><th>Posted</th><th>Handoff</th><th>Tickets</th><th>Hours waited</th><th>Note</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export default function HandoffLog({ log, projectKey, timeZone }) {
  const [copied, setCopied] = useState('');
  const list = log || [];

  async function copy() {
    const html = confluenceHtml(list, projectKey);
    const plain = list.map((e) => `${e.postedAt} ${e.from} → ${e.to} [${(e.postedTo || []).join(', ')}]\n${e.text}`).join('\n\n');
    try {
      if (window.ClipboardItem) {
        await navigator.clipboard.write([
          new window.ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) }),
        ]);
      } else {
        await navigator.clipboard.writeText(plain);
      }
      setCopied('Copied — paste into any Confluence page.');
    } catch {
      setCopied('Copy blocked by the browser.');
    }
  }

  if (!list.length) {
    return <p className="log-empty">No handoffs posted yet. Each posted note lands here.</p>;
  }
  return (
    <div className="log">
      <ol className="log-list">
        {list.slice(0, 6).map((e) => (
          <li key={e.postedAt} className="log-item">
            <span className="log-when num">{formatStamp(e.postedAt, timeZone)}</span>
            <span className="log-route">{e.from} → {e.to}</span>
            <span className="log-keys num">{(e.postedTo || []).join(' · ')}</span>
            <span className="log-via">{e.via === 'rovo' ? 'Rovo' : 'Orbit'}</span>
          </li>
        ))}
      </ol>
      <div className="log-actions">
        <button type="button" className="btn" onClick={copy}>Copy as Confluence page</button>
        {copied ? <span className="log-note">{copied}</span> : null}
      </div>
    </div>
  );
}
