import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import BriefPage from './pages/BriefPage';
import HandoffStrip from './components/HandoffStrip';
import BatonButton from './components/BatonButton';
import previewTax from './preview-tax.json';
import previewOvernight from './preview-overnight.json';
import previewReceipt from './preview-receipt.json';
import previewRouting from './preview-routing.json';
import previewScore from './preview-score.json';
import orbitMark from './assets/orbit.svg';
import './theme.css';

const DEFAULT_NOW = '2026-11-20T22:00:00.000Z';
const COUNTDOWN_START = '2026-11-21T01:13:00.000Z'; // 47 min left
const WINDOW_END = '2026-11-21T02:00:00.000Z';
const MISSED_80 = '2026-11-21T03:20:00.000Z'; // missed Alex by 80 min

const TOLU = { displayName: 'Tolu Adebayo', accountId: 'tolu' };
const ALEX = { displayName: 'Alex Chen', accountId: 'alex' };

const SHIFT_OUT = {
  id: 'lagos',
  name: 'Lagos',
  timezone: 'Africa/Lagos',
  start: '09:00',
  end: '18:00',
  endedAt: '2026-11-20T17:00:00.000Z',
  endedLocal: '18:00',
};

const SHIFT_IN = {
  id: 'us-west',
  name: 'San Francisco',
  timezone: 'America/Los_Angeles',
  start: '09:00',
  end: '18:00',
  startsAt: '2026-11-20T17:00:00.000Z',
  startsLocal: '09:00',
};

const V2_ANSWER = {
  id: 'q-api-v2-live',
  projectKey: 'SUN',
  question: 'Is the v2 API final?',
  askedAt: DEFAULT_NOW,
  askedBy: ALEX,
  askedFrom: 'San Francisco',
  waitingFor: 'Lagos',
  deliverAt: '2026-11-23T08:00:00.000Z',
  status: 'answered',
  answer:
    'Yes — this was already decided. “Decision: we are staying on API v2 — do not reopen.” (SUN-5) Do not reopen it.',
  citations: [
    {
      key: 'SUN-5',
      quote: 'Decision: we are staying on API v2 — do not reopen.',
      source: 'decision',
      url: null,
    },
  ],
  hoursSaved: 58,
  confidence: 1.05,
  source: 'orbit',
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function validatedScore(base, nowIso) {
  const score = clone(base);
  score.score = 93;
  score.label = 'Strong';
  score.validated = true;
  score.verdict = 'confirmed';
  score.statusCopy = 'Validated by San Francisco';
  score.validationScore = 100;
  score.breakdown = score.breakdown.map((row) => {
    if (row.key !== 'validation') return row;
    return { ...row, points: 30, detail: 'Confirmed by San Francisco.' };
  });
  if (score.trend) {
    score.trend.headline = 'Handoffs improving 62 → 93.';
    score.trend.points = score.trend.points.map((point, index, list) => {
      if (index !== list.length - 1) return point;
      return {
        ...point,
        score: 93,
        verdict: 'confirmed',
        validated: true,
        seeded: false,
      };
    });
  }
  score.acceptedAt = nowIso;
  return score;
}

function baseBrief(nowIso) {
  return {
    projectKey: 'SUN',
    generatedAt: nowIso,
    headline: '4 tickets almost finished. 2 decisions you should not reopen. 2 blockers aged overnight.',
    outgoingShift: SHIFT_OUT,
    incomingShift: SHIFT_IN,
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
    timeZoneTax: clone(previewTax),
    overnight: clone(previewOvernight),
    receipt: clone(previewReceipt),
    routing: clone(previewRouting),
    handoffScore: clone(previewScore),
  };
}

function skeletonBrief() {
  return {
    projectKey: 'SUN',
    headline: 'No brief yet.',
    outgoingShift: SHIFT_OUT,
    incomingShift: SHIFT_IN,
    baton: { acceptedAt: null },
    finishThese: [],
    doNotReopen: [],
    agedBlockers: [],
    first15: [],
  };
}

function RovoScene() {
  return (
    <div className="rovo-scene" aria-label="Orbit in Rovo">
      <header className="rovo-top">
        <div className="rovo-lockup">
          <img src={orbitMark} width="28" height="28" alt="" />
          <div>
            <p className="rovo-name">Orbit</p>
            <p className="rovo-kicker">in Rovo</p>
          </div>
        </div>
      </header>
      <div className="rovo-thread">
        <div className="rovo-bubble is-user">
          <p className="rovo-who">You</p>
          <p>How much time-zone tax did we pay?</p>
        </div>
        <div className="rovo-bubble is-agent">
          <p className="rovo-who">Orbit</p>
          <p>
            158 hours this week — the weekday hours tickets waited for someone asleep in the other city. Weekends and a city’s own overnight are not tax.
          </p>
          <ul className="rovo-keys">
            <li><span>SUN-8</span> Staging certificate expired · 31.3 h</li>
            <li><span>SUN-7</span> Waiting on copy from the client · 31.2 h</li>
            <li><span>SUN-2</span> Typography tokens · 27.9 h</li>
          </ul>
          <p>
            Three overnight answers saved 174 hours of waiting for Lagos Monday morning.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function PreviewVideo() {
  const [now, setNow] = useState(DEFAULT_NOW);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState('');
  const [brief, setBrief] = useState(() => skeletonBrief());
  const [view, setView] = useState('brief');
  const [cursor, setCursor] = useState({ x: 1600, y: 80, visible: false, down: false });
  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;
  const briefRef = useRef(brief);
  briefRef.current = brief;
  const nowRef = useRef(now);
  nowRef.current = now;

  const fullBrief = useMemo(() => baseBrief(now), [now]);

  useEffect(() => {
    const api = {
      now: () => nowRef.current,
      setNow(iso) {
        setNow(iso);
        return iso;
      },
      view: (name) => {
        setView(name || 'brief');
      },
      async loadDemo() {
        setBusy('seed');
        setProgress('Building the Lagos–SF demo…');
        await new Promise((r) => setTimeout(r, 900));
        setProgress('Finishing the brief…');
        await new Promise((r) => setTimeout(r, 500));
        const next = baseBrief(nowRef.current);
        setBrief(next);
        setLoaded(true);
        setBusy('');
        setProgress('');
        return true;
      },
      accept() {
        const at = nowRef.current;
        setBusy('baton');
        const current = briefRef.current && briefRef.current.timeZoneTax ? briefRef.current : baseBrief(at);
        const next = {
          ...current,
          baton: {
            acceptedAt: at,
            verdict: 'confirmed',
            acceptedBy: { displayName: 'Alex Chen' },
            incomingShift: SHIFT_IN,
          },
          handoffScore: validatedScore(current.handoffScore || previewScore, at),
        };
        setBrief(next);
        setBusy('');
        setLoaded(true);
        return next.handoffScore.score;
      },
      async ask(question) {
        const text = question || 'Is the v2 API final?';
        setBusy('ask');
        await new Promise((r) => setTimeout(r, 550));
        const at = nowRef.current;
        const current = briefRef.current && briefRef.current.overnight ? clone(briefRef.current) : baseBrief(at);
        const overnight = clone(current.overnight);
        const record = {
          ...V2_ANSWER,
          question: text,
          askedAt: at,
        };
        overnight.questions = [record, ...(overnight.questions || []).filter((item) => item.question !== text && item.id !== 'q-api-v2')];
        overnight.answeredCount = (overnight.questions || []).filter((item) => item.status === 'answered').length;
        overnight.queuedCount = (overnight.questions || []).filter((item) => item.status !== 'answered').length;
        overnight.total = overnight.questions.length;
        overnight.hoursSaved = overnight.questions
          .filter((item) => item.status === 'answered')
          .reduce((sum, item) => sum + (item.hoursSaved || 0), 0);
        overnight.headline = `${overnight.answeredCount} of ${overnight.total} answered, ${overnight.hoursSaved} waiting hours saved.`;
        current.overnight = overnight;
        setBrief(current);
        setBusy('');
        setLoaded(true);
        return record;
      },
      setCursor(next) {
        setCursor((prev) => ({ ...prev, ...next, visible: next.visible !== false }));
      },
      clickPulse() {
        setCursor((prev) => ({ ...prev, down: true }));
        setTimeout(() => setCursor((prev) => ({ ...prev, down: false })), 180);
      },
      state() {
        const b = briefRef.current || {};
        return {
          loaded,
          view,
          now: nowRef.current,
          score: b.handoffScore && b.handoffScore.score,
          validated: b.handoffScore && b.handoffScore.validated,
          baton: b.baton,
        };
      },
    };
    window.__orbit = api;
    return () => {
      if (window.__orbit === api) delete window.__orbit;
    };
  }, [loaded, view]);

  return (
    <>
      <style>{`
        html, body, #root { background: #0B0B0E; overflow: auto; scrollbar-width: none; }
        html::-webkit-scrollbar, body::-webkit-scrollbar { display: none; }
        .topbar { position: sticky; top: 0; z-index: 40; background: #0B0B0E; }
        body.recording, body.recording * { cursor: none !important; }
        .video-cursor {
          position: fixed;
          z-index: 99999;
          width: 22px;
          height: 22px;
          margin-left: -11px;
          margin-top: -11px;
          border: 2px solid #ffffff;
          border-radius: 50%;
          background: rgba(11,11,14,0.15);
          box-shadow: 0 0 0 1px rgba(11,11,14,0.8);
          pointer-events: none;
          transition: transform 80ms ease;
        }
        .video-cursor.is-down {
          transform: scale(0.78);
          background: #2EBD85;
          border-color: #2EBD85;
        }
        .shell { animation: brief-in 420ms ease; }
        @keyframes brief-in {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: none; }
        }
        .rovo-scene {
          min-height: 100vh;
          background: #0B0B0E;
          padding: 72px 160px 80px;
          color: #fff;
        }
        .rovo-lockup { display: flex; align-items: center; gap: 12px; }
        .rovo-lockup img { display: block; }
        .rovo-name { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.04em; }
        .rovo-kicker { margin: 0; font-size: 14px; font-weight: 700; color: #2EBD85; letter-spacing: 0.04em; text-transform: uppercase; }
        .rovo-thread { margin-top: 64px; display: flex; flex-direction: column; gap: 24px; max-width: 920px; }
        .rovo-bubble {
          border: 1px solid #22242A;
          background: #141519;
          border-radius: 8px;
          padding: 20px 24px;
        }
        .rovo-bubble.is-user { align-self: flex-end; max-width: 640px; background: #0B0B0E; }
        .rovo-bubble p { margin: 0 0 8px; font-size: 18px; font-weight: 700; line-height: 1.5; }
        .rovo-bubble p:last-child { margin-bottom: 0; }
        .rovo-who { font-size: 12px !important; font-weight: 700 !important; letter-spacing: 0.08em; text-transform: uppercase; color: #C5CAD3; margin-bottom: 10px !important; }
        .rovo-bubble.is-agent .rovo-who { color: #2EBD85; }
        .rovo-keys { list-style: none; margin: 16px 0; padding: 0; }
        .rovo-keys li { font-size: 16px; font-weight: 700; color: #C5CAD3; padding: 8px 0; border-top: 1px solid #22242A; }
        .rovo-keys li span { color: #2EBD85; margin-right: 12px; }
        .lower-third {
          position: fixed;
          left: 48px;
          bottom: 40px;
          z-index: 9000;
          display: flex;
          align-items: center;
          gap: 14px;
          pointer-events: none;
        }
        .lower-third[data-show="0"] { opacity: 0; }
        .lower-third { opacity: 1; transition: opacity 280ms ease; }
        .lower-third .tick { width: 8px; height: 24px; background: #2EBD85; border-radius: 1px; }
        .lower-third .label { font-size: 22px; font-weight: 800; letter-spacing: -0.03em; color: #fff; }
      `}</style>
      {view === 'rovo' ? (
        <RovoScene />
      ) : !loaded ? (
        <div className="app">
          <HandoffStrip
            outgoing={SHIFT_OUT}
            incoming={SHIFT_IN}
            now={now}
            actions={
              <>
                <BatonButton baton={brief && brief.baton} busy={busy === 'baton'} onAccept={() => window.__orbit && window.__orbit.accept()} incoming={SHIFT_IN} />
                <button type="button" className="btn" onClick={() => window.__orbit && window.__orbit.loadDemo()} disabled={Boolean(busy)}>
                  {busy === 'seed' ? 'Seeding…' : 'Load Lagos–SF demo'}
                </button>
                <button type="button" className="btn" disabled={Boolean(busy)}>Close my shift</button>
              </>
            }
          />
          <div className="shell">
            {progress ? <p className="progress-note">{progress}</p> : null}
            <h1 className="headline">No brief yet.</h1>
          </div>
        </div>
      ) : (
        <BriefPage
          brief={brief}
          progress={progress}
          busy={busy}
          now={now}
          onAccept={() => window.__orbit && window.__orbit.accept()}
          onSeed={() => window.__orbit && window.__orbit.loadDemo()}
          onClose={() => {}}
          onAsk={(question) => window.__orbit && window.__orbit.ask(question)}
        />
      )}
      <div
        id="orbit-lower"
        className="lower-third"
        data-show="0"
        style={{ opacity: 0 }}
      >
        <span className="tick" />
        <span className="label" id="orbit-lower-label" />
      </div>
      {cursor.visible ? (
        <div
          className={`video-cursor${cursor.down ? ' is-down' : ''}`}
          style={{ left: cursor.x, top: cursor.y }}
        />
      ) : null}
    </>
  );
}

createRoot(document.getElementById('root')).render(<PreviewVideo />);
