import React, { useEffect, useState } from 'react';
import HandoffStrip from '../components/HandoffStrip';
import BatonButton from '../components/BatonButton';
import SectionCard from '../components/SectionCard';
import ErrorBanner from '../components/ErrorBanner';
import TaxMeter from '../components/TaxMeter';
import OvernightCard from '../components/OvernightCard';
import ReceiptCard from '../components/ReceiptCard';
import RoutingCard from '../components/RoutingCard';
import ScoreCard from '../components/ScoreCard';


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
  now,
}) {
  const clock = useClock(now);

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
        <ReceiptCard receipt={brief && brief.receipt} />
        <TaxMeter tax={brief && brief.timeZoneTax} now={clock} />
        <RoutingCard routing={brief && brief.routing} />
        <OvernightCard overnight={brief && brief.overnight} routing={brief && brief.routing} busy={busy} onAsk={onAsk} />
        <ScoreCard score={brief && brief.handoffScore} />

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

        {brief && brief.pingWhenAwake && brief.pingWhenAwake.length ? (
          <div className="ping">
            <strong>Ping when {(brief.outgoingShift && brief.outgoingShift.name) || 'the outgoing shift'} wakes: </strong>
            {brief.pingWhenAwake.map((person) => person.displayName || person.accountId).join(', ')}
          </div>
        ) : null}
      </div>
    </div>
  );
}
