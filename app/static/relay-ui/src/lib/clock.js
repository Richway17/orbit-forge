export function formatLocalClock(date, timeZone, withSeconds = true) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: withSeconds ? '2-digit' : undefined,
    hourCycle: 'h23',
  });
  return fmt.format(date);
}

export function shortZone(timeZone) {
  if (!timeZone) return 'UTC';
  if (timeZone === 'America/Los_Angeles') return 'PT';
  if (timeZone === 'Africa/Lagos') return 'WAT';
  if (timeZone === 'Europe/London') return 'UK';
  const tail = timeZone.split('/').pop() || timeZone;
  return tail.replace(/_/g, ' ');
}

export function formatStamp(iso, timeZone) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const clock = formatLocalClock(date, timeZone || 'UTC', false);
  return `${clock} ${shortZone(timeZone)}`;
}

export function utcOffsetHours(date, timeZone) {
  if (!timeZone) return 0;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: 'numeric',
      timeZoneName: 'longOffset',
      hourCycle: 'h23',
    }).formatToParts(date);
    const name = (parts.find((part) => part.type === 'timeZoneName') || {}).value || '';
    const match = /([+-])(\d{1,2})(?::(\d{2}))?/.exec(name);
    if (!match) return 0;
    const sign = match[1] === '-' ? -1 : 1;
    return sign * (Number(match[2]) + Number(match[3] || 0) / 60);
  } catch {
    return 0;
  }
}

export function parseHours(hm) {
  const [h, m] = String(hm || '09:00').split(':').map(Number);
  return (h || 0) + (m || 0) / 60;
}

export function localHoursToUtcHours(hm, offsetHours) {
  return (parseHours(hm) - (offsetHours || 0) + 24) % 24;
}
