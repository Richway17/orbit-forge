import React, { useEffect, useState } from 'react';
import orbitMark from '../assets/orbit.svg';
import { formatLocalClock, localHoursToUtcHours, shortZone, utcOffsetHours } from '../lib/clock';

const WIDTH = 1000;

function shiftSegments(shift, now) {
  if (!shift) return [];
  const offset = utcOffsetHours(now, shift.timezone);
  const start = localHoursToUtcHours(shift.start || '09:00', offset);
  const end = localHoursToUtcHours(shift.end || '18:00', offset);
  if (end > start) return [{ start, end }];
  return [{ start, end: 24 }, { start: 0, end }];
}

function hoursToX(hours) {
  return (hours / 24) * WIDTH;
}

export default function HandoffStrip({ outgoing, incoming, now: nowProp, actions }) {
  const [nowTick, setNowTick] = useState(() => new Date());
  useEffect(() => {
    if (nowProp) return undefined;
    const id = setInterval(() => setNowTick(new Date()), 15000);
    return () => clearInterval(id);
  }, [nowProp]);

  const now = nowProp ? new Date(nowProp) : nowTick;
  const outName = (outgoing && outgoing.name) || 'Lagos';
  const inName = (incoming && incoming.name) || 'San Francisco';
  const outTz = (outgoing && outgoing.timezone) || 'Africa/Lagos';
  const inTz = (incoming && incoming.timezone) || 'America/Los_Angeles';
  const nowUtc = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;

  const blocks = [
    { name: outName, segments: shiftSegments(outgoing, now) },
    { name: inName, segments: shiftSegments(incoming, now) },
  ];

  return (
    <header className="topbar">
      <div className="topbar-row">
        <div className="lockup" aria-label="Orbit">
          <img className="lockup-mark" src={orbitMark} alt="" width="24" height="24" />
          <span className="lockup-word">Orbit</span>
        </div>
        <div className="pair">
          <div className="pair-title">
            {outName} <span className="pair-arrow" aria-hidden="true">→</span> {inName}
          </div>
          <div className="clocks">
            <span>
              {outName} <strong className="num">{formatLocalClock(now, outTz, false)}</strong> {shortZone(outTz)}
            </span>
            <span>
              {inName} <strong className="num">{formatLocalClock(now, inTz, false)}</strong> {shortZone(inTz)}
            </span>
          </div>
        </div>
        <div className="actions">{actions}</div>
      </div>
      <div className="timeline" aria-label="24-hour shift timeline">
        <svg className="timeline-bar" viewBox={`0 0 ${WIDTH} 16`} preserveAspectRatio="none" role="img">
          <title>{`${outName} and ${inName} shift hours, with the current time marked.`}</title>
          <rect x="0" y="6" width={WIDTH} height="4" rx="2" fill="#22242A" />
          {blocks.flatMap((block) =>
            block.segments.map((seg, index) => (
              <rect
                key={`${block.name}-${index}`}
                x={hoursToX(seg.start)}
                y="4"
                width={Math.max(2, hoursToX(seg.end) - hoursToX(seg.start))}
                height="8"
                rx="2"
                fill="#3A3D46"
              />
            ))
          )}
          <line
            x1={hoursToX(nowUtc)}
            x2={hoursToX(nowUtc)}
            y1="1"
            y2="15"
            stroke="#2EBD85"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        <div className="timeline-label">
          <span>
            {outName} {outgoing && outgoing.start ? `${outgoing.start}–${outgoing.end}` : '09:00–18:00'} {shortZone(outTz)}
          </span>
          <span>24 hours</span>
          <span>
            {inName} {incoming && incoming.start ? `${incoming.start}–${incoming.end}` : '09:00–18:00'} {shortZone(inTz)}
          </span>
        </div>
      </div>
    </header>
  );
}
