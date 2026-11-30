import React from 'react';

function TrendBars({ points }) {
  const list = points || [];
  if (!list.length) return null;
  const max = Math.max(100, ...list.map((point) => Number(point.score) || 0));
  const gap = 8;
  const barW = 16;
  const chartH = 48;
  const labelH = 20;
  const width = list.length * barW + (list.length - 1) * gap;
  return (
    <svg className="score-trend" viewBox={`0 0 ${width} ${chartH + labelH}`} width={width} height={chartH + labelH} role="img" aria-label="Two-week handoff score trend">
      {list.map((point, index) => {
        const height = Math.max(4, Math.round(((Number(point.score) || 0) / max) * chartH));
        const x = index * (barW + gap);
        const y = chartH - height;
        const current = index === list.length - 1;
        const flagged = point.verdict === 'flagged';
        const fill = flagged ? '#F6465D' : current ? '#2EBD85' : point.validated ? '#2EBD85' : '#C5CAD3';
        const opacity = flagged || current ? 1 : point.validated ? 0.75 : 0.45;
        const day = String(point.date).slice(-2);
        return (
          <g key={point.date}>
            <title>{`${point.label}: ${point.score}`}</title>
            <rect x={x} y={y} width={barW} height={height} rx="2" fill={fill} fillOpacity={opacity} />
            <text x={x + barW / 2} y={chartH + 14} textAnchor="middle" fill="#C5CAD3" fontSize="12" fontWeight="700" fontFamily="Inter, sans-serif">
              {day}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function ScoreCard({ score }) {
  if (!score) return null;
  const trend = score.trend || null;
  return (
    <section className="score-card" aria-label="Handoff score">
      <div className="score-hero">
        <span className="score-value num">{score.score}</span>
        <div className="score-copy">
          <p className="score-name">Handoff score</p>
          <p className="score-state">
            {score.label}
            {score.statusCopy ? ` · ${score.statusCopy}` : ''}
          </p>
        </div>
      </div>
      {score.breakdown && score.breakdown.length ? (
        <div className="score-facts">
          {score.breakdown.map((row) => (
            <span key={row.key}>
              {row.name}
              <b className="num">
                {row.points}/{row.max}
              </b>
            </span>
          ))}
        </div>
      ) : null}
      {trend && trend.weekly ? (
        <div className="score-week">
          <span className="score-week-value num">{trend.weekly.score}</span>
          <div>
            <p className="score-week-name">Weekly handoff score</p>
            <p className="score-week-copy num">
              {trend.weekly.delta == null
                ? `${trend.weekly.days} handoffs this week`
                : `${trend.weekly.delta > 0 ? '+' : ''}${trend.weekly.delta} vs last week (${trend.weekly.previous})`}
              {` · best ${trend.weekly.best.label} ${trend.weekly.best.score} · weakest ${trend.weekly.worst.label} ${trend.weekly.worst.score}`}
            </p>
          </div>
        </div>
      ) : null}
      {trend ? (
        <div className="score-trend-block">
          <p className="score-trend-kicker">Two-week trend</p>
          <p className="score-trend-headline">{trend.headline}</p>
          <TrendBars points={trend.points} />
          {trend.disclaimer ? <p className="score-disclaimer">{trend.disclaimer}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
