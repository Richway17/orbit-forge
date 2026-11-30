import { liveCostHours } from '../lib/liveCost';
import React, { useEffect, useState } from 'react';
import HandoffStrip from '../components/HandoffStrip';
import BatonButton from '../components/BatonButton';
import SectionCard from '../components/SectionCard';
import ErrorBanner from '../components/ErrorBanner';
import TaxMeter from '../components/TaxMeter';
import OvernightCard from '../components/OvernightCard';
import RoutingCard from '../components/RoutingCard';
import ScoreCard from '../components/ScoreCard';
import TenSecondCard from '../components/TenSecondCard';
import CostMeter from '../components/CostMeter';
import GhostHours from '../components/GhostHours';
import HandoffNote from '../components/HandoffNote';
import Disclosure from '../components/Disclosure';
import HandoffLog from '../components/HandoffLog';

function handoffSummary(brief) {
  const h = brief.handoff;
  if (h.posted && h.posted.postedTo && h.posted.postedTo.length) return `Posted to ${h.posted.postedTo.join(', ')}`;
  const g = brief.wakeGuard;
  const keys = (h.issueKeys || []).length;
  return `${keys} tickets ready${g && g.holds ? ` · ${g.headline}` : ''}`;
}

function scoreSummary(score) {
  const w = score.trend && score.trend.weekly;
  if (!w) return `Today ${score.score}`;
  return `${w.score} this week${w.delta == null ? '' : ` · ${w.delta > 0 ? '+' : ''}${w.delta} vs last`} · today ${score.score}`;
}


function useClock(injected) {
  const [now, setNow] = useState(() => (injected ? new Date(injected) : new Date()));
  useEffect(() => {
    if (injected) {
      setNow(new Date(injected));
      return undefined;
    }
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, [injected]);
  return now;
}

export default function BriefPage({
  brief,
  error,
  progress,
  busy,
  onAccept,
  onSeed,
  onClose,
  onDismissError,
  onAsk,
  onPost,
  onSaveRate,
  now,
  initialTab = 'tonight',
  ghostPosition = 1,
  openPanel = null,
}) {
  const clock = useClock(now);
  const liveHours = brief && brief.handoffCost ? liveCostHours(brief.handoffCost, clock) : null;
  // Only people who actually sit in the outgoing city; never "ping when SF wakes: <someone in Lagos>".
  const cityOf = new Map(((brief && brief.wakeGuard && brief.wakeGuard.people) || []).map((p) => [p.displayName, p.city]));
  const outName = brief && brief.outgoingShift && brief.outgoingShift.name;
  const pingList = ((brief && brief.pingWhenAwake) || []).filter((p) => {
    const city = cityOf.get(p.displayName);
    return !city || city === outName;
  });
  // Nothing to hand over and nothing waited: show one clean empty state, not a wall of zeros.
  const quiet = Boolean(brief)
    && !((brief.handoff && brief.handoff.lines) || []).length
    && !((brief.ghostHours && brief.ghostHours.lanes) || []).length
    && !(brief.handoffCost && brief.handoffCost.hours > 0);
  const [tab, setTab] = useState(initialTab);
  const projectKey = brief && brief.projectKey;
  const viewerTz = (brief && brief.incomingShift && brief.incomingShift.timezone) || 'UTC';

  return (
    <div className="app">
      <HandoffStrip
        outgoing={brief && brief.outgoingShift}
        incoming={brief && brief.incomingShift}
        now={now}
        actions={
          <>
            <BatonButton
              baton={brief && brief.baton}
              busy={busy === 'baton'}
              onAccept={onAccept}
              incoming={brief && brief.incomingShift}
            />
            <button type="button" className="btn" onClick={onSeed} disabled={Boolean(busy)}>
              {busy === 'seed' ? 'Seeding…' : 'Load Lagos–SF demo'}
            </button>
            <button type="button" className="btn" onClick={onClose} disabled={Boolean(busy)}>
              {busy === 'close' ? 'Closing…' : 'Close my shift'}
            </button>
          </>
        }
      />
      <div className="shell">
        <ErrorBanner error={error} onDismiss={onDismissError} />
        {progress ? <p className="progress-note">{progress}</p> : null}
        <h1 className="headline">{(brief && brief.headline) || 'No brief yet.'}</h1>
        <nav className="tabs" role="tablist" aria-label="Orbit views">
          {[
            ['tonight', 'Tonight'],
            ['brief', 'Full brief'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`tab${tab === id ? ' is-active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        {tab === 'tonight' && quiet ? (
          <>
            <GhostHours ghost={brief && brief.ghostHours} projectKey={projectKey} initialPosition={ghostPosition} onSeed={onSeed} busy={busy} />
            {(brief.handoffLog || []).length ? (
              <Disclosure title="Handoff log" defaultOpen={openPanel === 'log'} summary={`${brief.handoffLog.length} posted · copy to Confluence`}>
                <HandoffLog log={brief.handoffLog} projectKey={projectKey} timeZone={viewerTz} />
              </Disclosure>
            ) : null}
          </>
        ) : tab === 'tonight' ? (
          <>
            <div className="tonight-top">
              <TenSecondCard brief={brief} liveHours={liveHours} />
              <CostMeter cost={brief && brief.handoffCost} now={now} liveHours={liveHours} onSaveRate={onSaveRate} busy={busy} />
            </div>
            <GhostHours ghost={brief && brief.ghostHours} projectKey={projectKey} initialPosition={ghostPosition} onSeed={onSeed} busy={busy} />
            {brief && brief.handoff ? (
              <Disclosure
                title="Handoff note"
                defaultOpen={openPanel === 'handoff' || (!brief.handoff.posted && (brief.handoff.lines || []).length > 0)}
                summary={handoffSummary(brief)}
                tone={brief.handoff.posted ? 'ok' : brief.wakeGuard && brief.wakeGuard.holds ? 'hold' : null}
              >
                <HandoffNote
                  embedded
                  liveHours={liveHours}
                  handoff={brief.handoff}
                  guard={brief.wakeGuard}
                  projectKey={projectKey}
                  busy={busy}
                  onPost={onPost}
                  timeZone={(brief.outgoingShift && brief.outgoingShift.timezone) || viewerTz}
                />
              </Disclosure>
            ) : null}
            {brief && brief.handoffScore ? (
              <Disclosure title="Weekly handoff score" defaultOpen={openPanel === 'score'} summary={scoreSummary(brief.handoffScore)}>
                <ScoreCard score={brief.handoffScore} />
              </Disclosure>
            ) : null}
            {brief ? (
              <Disclosure
                title="Handoff log"
                defaultOpen={openPanel === 'log'}
                summary={(brief.handoffLog || []).length ? `${brief.handoffLog.length} posted · copy to Confluence` : 'Nothing posted yet'}
              >
                <HandoffLog log={brief.handoffLog} projectKey={projectKey} timeZone={viewerTz} />
              </Disclosure>
            ) : null}
          </>
        ) : (
          <>
            <TaxMeter tax={brief && brief.timeZoneTax} receipt={brief && brief.receipt} now={clock} />
            <RoutingCard routing={brief && brief.routing} />
            <OvernightCard overnight={brief && brief.overnight} routing={brief && brief.routing} busy={busy} onAsk={onAsk} />

            <div className="sections">
              <SectionCard
                title="Finish these"
                subtitle="Almost-done work. Complete it — do not restart it."
                items={(brief && brief.finishThese) || []}
                empty="Nothing almost finished on the outgoing shift."
              />
              <SectionCard
                title="Do not reopen"
                subtitle="Decisions already locked. Read them. Leave them closed."
                items={(brief && brief.doNotReopen) || []}
                empty="No locked decisions on this brief."
              />
              <SectionCard
                title="Aged blockers"
                subtitle="Work that sat stuck across the shift boundary."
                items={(brief && brief.agedBlockers) || []}
                empty="No blockers aged overnight."
              />
              <SectionCard
                title="First 15 minutes"
                subtitle="The ranked start plan for the incoming shift."
                items={(brief && brief.first15) || []}
                empty="Quiet start — nothing is waiting in the first 15 minutes."
              />
            </div>
          </>
        )}

        {pingList.length ? (
          <div className="ping">
            <strong>Ping when {(brief.outgoingShift && brief.outgoingShift.name) || 'the outgoing shift'} wakes: </strong>
            {pingList.map((person) => person.displayName || person.accountId).join(', ')}
          </div>
        ) : null}
      </div>
    </div>
  );
}
