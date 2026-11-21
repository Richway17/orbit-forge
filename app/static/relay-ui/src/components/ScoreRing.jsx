import React from 'react';

const SIZE = 112;
const STROKE = 10;
const RADIUS = (SIZE - STROKE) / 2;
const CIRC = 2 * Math.PI * RADIUS;

export default function ScoreRing({ score, label, compact }) {
  const value = Math.max(0, Math.min(100, Number(score) || 0));
  const offset = CIRC * (1 - value / 100);
  const tone = label === 'Strong' ? 'score-strong' : label === 'Steady' ? 'score-steady' : 'score-needs';
  return (
    <div className={`score-block ${tone}`}>
      <svg className="score-ring" viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`Handoff score ${value} out of 100, ${label || ''}`}>
        <circle className="score-ring-track" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} />
        <circle
          className="score-ring-value"
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          strokeDasharray={CIRC}
          strokeDashoffset={offset}
        />
        <text className="score-center" x="50%" y="50%" textAnchor="middle" dominantBaseline="central">
          {value}
        </text>
        {!compact ? (
          <text className="score-sub" x="50%" y="76%" textAnchor="middle">
            / 100
          </text>
        ) : null}
      </svg>
      {label ? <div className="score-label">{label} handoff</div> : null}
    </div>
  );
}
