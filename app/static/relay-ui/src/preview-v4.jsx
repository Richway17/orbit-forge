import React from 'react';
import { createRoot } from 'react-dom/client';
import BriefPage from './pages/BriefPage';
import TenSecondCard from './components/TenSecondCard';
import CostMeter from './components/CostMeter';
import GhostHours from './components/GhostHours';
import HandoffNote from './components/HandoffNote';
import ScoreCard from './components/ScoreCard';
import HandoffLog from './components/HandoffLog';
import unposted from './preview-v4-brief.json';
import posted from './preview-v4-brief-posted.json';
import empty from './preview-v4-brief-empty.json';
import './theme.css';

// Video-only highlight for the Rovo button (preview build, never shipped).
if (new URLSearchParams(window.location.search).get('ring') === 'rovo') {
  const style = document.createElement('style');
  style.textContent = '.ghost-move-actions .btn{box-shadow:0 0 0 3px #2ebd85,0 0 0 9px rgba(46,189,133,.22)}';
  document.head.appendChild(style);
}

// Faithful local render: the brief JSON is produced by the real backend
// (scripts/preview-brief.js → compileBrief + loadBrief on the demo tickets).
const params = new URLSearchParams(window.location.search);
const generated = params.get('empty') ? empty : params.get('posted') ? posted : unposted;
const NOW = new Date(generated.generatedAt);
const tab = params.get('tab') || 'tonight';
const ghostPosition = params.has('ghost') ? Number(params.get('ghost')) : 1;
const openPanel = params.get('open');
const brief = JSON.parse(JSON.stringify(generated));
function Focus({ name }) {
  const parts = {
    tensec: <TenSecondCard brief={brief} />,
    top: (
      <div className="tonight-top">
        <TenSecondCard brief={brief} />
        <CostMeter cost={brief.handoffCost} now={NOW} />
      </div>
    ),
    cost: <CostMeter cost={brief.handoffCost} now={NOW} />,
    ghost: <GhostHours ghost={brief.ghostHours} projectKey="SUN" initialPosition={ghostPosition} />,
    handoff: <HandoffNote handoff={brief.handoff} guard={brief.wakeGuard} projectKey="SUN" busy="" timeZone="Africa/Lagos" onPost={() => {}} />,
    log: <HandoffLog log={brief.handoffLog} projectKey="SUN" timeZone="America/Los_Angeles" />,
    score: <ScoreCard score={brief.handoffScore} />,
  };
  return (
    <div className="app focus">
      <div className="shell">{parts[name]}</div>
    </div>
  );
}

function Preview() {
  if (params.get('focus')) return <Focus name={params.get('focus')} />;
  return (
    <BriefPage
      brief={brief}
      busy=""
      now={NOW}
      initialTab={tab}
      ghostPosition={ghostPosition}
      openPanel={openPanel}
      onAccept={() => {}}
      onSeed={() => {}}
      onClose={() => {}}
      onAsk={() => {}}
      onPost={() => {}}
      onSaveRate={() => {}}
    />
  );
}

createRoot(document.getElementById('root')).render(<Preview />);
