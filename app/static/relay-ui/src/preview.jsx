import React from 'react';
import { createRoot } from 'react-dom/client';
import BriefPage from './pages/BriefPage';
import previewTax from './preview-tax.json';
import previewOvernight from './preview-overnight.json';
import previewReceipt from './preview-receipt.json';
import previewRouting from './preview-routing.json';
import previewScore from './preview-score.json';
import './theme.css';

const DEFAULT_NOW = new Date('2026-11-20T22:00:00.000Z');

function previewNow() {
  if (typeof window === 'undefined') return DEFAULT_NOW;
  const at = new URLSearchParams(window.location.search).get('at');
  if (!at) return DEFAULT_NOW;
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? DEFAULT_NOW : date;
}

const NOW = previewNow();
const TOLU = { displayName: 'Tolu Adebayo', accountId: 'tolu' };

const brief = {
  projectKey: 'SUN',
  generatedAt: NOW.toISOString(),
  headline: '4 tickets almost finished. 2 decisions you should not reopen. 2 blockers aged overnight.',
  outgoingShift: {
    id: 'lagos',
    name: 'Lagos',
    timezone: 'Africa/Lagos',
    start: '09:00',
    end: '18:00',
    endedAt: '2026-11-20T17:00:00.000Z',
    endedLocal: '18:00',
  },
  incomingShift: {
    id: 'us-west',
    name: 'San Francisco',
    timezone: 'America/Los_Angeles',
    start: '09:00',
    end: '18:00',
    startsAt: '2026-11-20T17:00:00.000Z',
    startsLocal: '09:00',
  },
  baton: { acceptedAt: null },
  finishThese: [
    { key: 'SUN-4', summary: 'Session timeout copy', assignee: TOLU, reasons: ['Tolu: Logic is in. Need Alex to write the timeout copy and close this out.'] },
    { key: 'SUN-3', summary: 'Webhook retry queue', assignee: TOLU, reasons: ['Tolu: Queue is wired. One test left — please finish this, do not rewrite the retry policy.'] },
    { key: 'SUN-2', summary: 'Typography tokens', assignee: TOLU, reasons: ['Tolu: Almost there. Please finish these typography tokens first thing in San Francisco.'] },
    { key: 'SUN-1', summary: 'Caption renderer polish', assignee: TOLU, reasons: ['Tolu: Ready for Alex to merge when San Francisco starts. Do not restart this work — it is almost done.'] },
  ],
  doNotReopen: [
    { issueKey: 'SUN-6', summary: 'Keep the dark brief theme', quote: 'Decision: the Orbit brief stays dark in both Jira themes — do not reopen.' },
    { issueKey: 'SUN-5', summary: 'Pick an API version', quote: 'Decision: we are staying on API v2 — do not reopen.' },
  ],
  agedBlockers: [
    { key: 'SUN-8', summary: 'Staging certificate expired', assignee: TOLU, ageHours: 14, ageLabel: 'Blocked 14h', reason: 'Blocked 14h' },
    { key: 'SUN-7', summary: 'Waiting on copy from the client', assignee: TOLU, ageHours: 14, ageLabel: 'Blocked 14h', reason: 'Blocked 14h' },
  ],
  first15: [
    { key: 'SUN-4', summary: 'Session timeout copy', action: 'Finish this — do not restart it.', reason: 'Tolu: Logic is in. Need Alex to write the timeout copy and close this out.' },
    { key: 'SUN-3', summary: 'Webhook retry queue', action: 'Finish this — do not restart it.', reason: 'Tolu: Queue is wired. One test left — please finish this, do not rewrite the retry policy.' },
    { key: 'SUN-2', summary: 'Typography tokens', action: 'Finish this — do not restart it.', reason: 'Tolu: Almost there. Please finish these typography tokens first thing in San Francisco.' },
    { key: 'SUN-1', summary: 'Caption renderer polish', action: 'Finish this — do not restart it.', reason: 'Tolu: Ready for Alex to merge when San Francisco starts.' },
    { key: 'SUN-8', summary: 'Staging certificate expired', action: 'Unstick or ping the outgoing shift.', reason: 'Blocked for 14 hours' },
  ],
  pingWhenAwake: [TOLU],
  timeZoneTax: previewTax,
  overnight: previewOvernight,
  receipt: previewReceipt,
  routing: previewRouting,
  handoffScore: previewScore,
};

function Preview() {
  return <BriefPage brief={brief} busy="" now={NOW} onAccept={() => {}} onSeed={() => {}} onClose={() => {}} onAsk={() => {}} />;
}

const root = createRoot(document.getElementById('root'));
root.render(<Preview />);
