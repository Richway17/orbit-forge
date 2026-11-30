import React from 'react';
import { openIssue } from '../lib/bridge';

function itemKey(item) {
  return item.key || item.issueKey;
}

function itemNote(item) {
  const note = item.action || item.reason || (item.reasons && item.reasons[0]) || item.quote || '';
  if (item.ageLabel && note === item.ageLabel) return '';
  return note;
}

function itemWho(item) {
  const assignee = item.assignee;
  if (!assignee) return '';
  if (typeof assignee === 'string') return assignee;
  return assignee.displayName || assignee.name || '';
}

function itemTag(item) {
  if (item.ageLabel) return { text: item.ageLabel, blocked: true, title: item.sinceLabel ? `Blocked ${item.sinceLabel}` : undefined };
  return null;
}

export default function SectionCard({ title, subtitle, items, empty }) {
  return (
    <section className="section">
      <div className="section-head">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p className="subtitle">{subtitle}</p> : null}
        </div>
        <div className="count">{items && items.length ? items.length : 'None'}</div>
      </div>
      {items && items.length ? (
        <ul className="item-list">
          {items.map((item) => {
            const key = itemKey(item);
            const note = itemNote(item);
            const who = itemWho(item);
            const tag = itemTag(item);
            return (
              <li className="item" key={key || item.summary}>
                <button type="button" className="key-btn" onClick={() => openIssue(key)}>
                  {key}
                </button>
                <div className="item-body">
                  <div className="item-summary">{item.summary}</div>
                  {note ? <div className="item-note">{note}</div> : null}
                  {item.sinceLabel ? <div className="item-note num">Blocked {item.sinceLabel}</div> : null}
                </div>
                <div className="item-meta">
                  {who ? <span className="item-who">{who}</span> : null}
                  {tag ? <span className={tag.blocked ? 'tag tag-blocked' : 'tag'} title={tag.title}>{tag.text}</span> : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="empty">{empty}</p>
      )}
    </section>
  );
}
