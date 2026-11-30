export function formatSpan(ms) {
  const minutes = Math.max(0, Math.round(Number(ms) / 60000));
  if (minutes < 120) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest} min`;
}

function zoneShort(tz) {
  if (tz === 'America/Los_Angeles') return 'PT';
  if (tz === 'Africa/Lagos') return 'WAT';
  return String(tz || '').split('/').pop().replace(/_/g, ' ');
}

function firstName(displayName) {
  const text = String(displayName || '').trim();
  return text.split(/\s+/)[0] || text;
}

export function liveOverlap(overlap, now = new Date()) {
  if (!overlap) return null;
  const instant = now instanceof Date ? now : new Date(now);
  const start = overlap.windowStart ? new Date(overlap.windowStart) : null;
  const end = overlap.windowEnd ? new Date(overlap.windowEnd) : null;
  const name = overlap.firstName || firstName(overlap.personName);
  const key = overlap.key;
  if (start && !Number.isNaN(start.getTime()) && instant < start) {
    const ms = start.getTime() - instant.getTime();
    return { ...overlap, state: 'upcoming', firstName: name, copy: `${name} starts in ${formatSpan(ms)}` };
  }
  if (end && !Number.isNaN(end.getTime()) && instant < end) {
    const ms = end.getTime() - instant.getTime();
    return {
      ...overlap,
      state: 'open',
      firstName: name,
      minutesLeft: Math.round(ms / 60000),
      copy: `${formatSpan(ms)} left to move ${key} while ${name} is still awake`,
    };
  }
  if (overlap.state === 'missed' && overlap.copy && /^Missed /.test(overlap.copy)) {
    const next = overlap.nextStart ? new Date(overlap.nextStart) : null;
    if (next && instant < next) return { ...overlap, copy: `${overlap.copy} (in ${formatSpan(next.getTime() - instant.getTime())})` };
    return overlap;
  }
  if (end && !Number.isNaN(end.getTime()) && instant >= end) {
    const ms = instant.getTime() - end.getTime();
    const tz = overlap.timezone;
    const at = tz
      ? `${new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz }).format(end)} ${zoneShort(tz)}`
      : new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(end);
    return {
      ...overlap,
      state: 'missed',
      firstName: name,
      minutesAgo: Math.round(ms / 60000),
      copy: `Missed ${name}: off shift since ${at}`,
    };
  }
  return overlap;
}
