'use strict';

const { zonedParts, HOUR_MS, DEFAULT_SHIFTS } = require('../brief/shifts');
const { atLocal, formatHours, roundHours } = require('./compute');
const { computeOverlap, findNearMiss } = require('./overlap');

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const FROM_MONDAY = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

function weekRange(now = new Date(), timeZone = 'Africa/Lagos') {
  const instant = now instanceof Date ? now : new Date(now);
  const parts = zonedParts(instant, timeZone);
  const delta = FROM_MONDAY[parts.weekday];
  if (delta == null) throw new Error(`Unexpected weekday: ${parts.weekday}`);
  const mondayUtc = Date.UTC(parts.year, parts.month - 1, parts.day) - delta * 24 * 60 * 60 * 1000;
  const mon = new Date(mondayUtc);
  const start = atLocal(timeZone, mon.getUTCFullYear(), mon.getUTCMonth() + 1, mon.getUTCDate(), 0, 0);
  const next = new Date(mondayUtc + 7 * 24 * 60 * 60 * 1000);
  const end = atLocal(timeZone, next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 0, 0);
  const through = instant < end ? instant : new Date(end.getTime() - 1);
  const startParts = zonedParts(start, timeZone);
  const endParts = zonedParts(through, timeZone);
  let label;
  if (startParts.month === endParts.month && startParts.year === endParts.year) {
    label = `${Number(startParts.day)}–${Number(endParts.day)} ${MONTHS[endParts.month - 1]} ${endParts.year}`;
  } else if (startParts.year === endParts.year) {
    label = `${Number(startParts.day)} ${MONTHS[startParts.month - 1]} – ${Number(endParts.day)} ${MONTHS[endParts.month - 1]} ${endParts.year}`;
  } else {
    label = `${Number(startParts.day)} ${MONTHS[startParts.month - 1]} ${startParts.year} – ${Number(endParts.day)} ${MONTHS[endParts.month - 1]} ${endParts.year}`;
  }
  return { start, end, through, label, timeZone };
}

function hoursInRange(slices, start, end) {
  let hours = 0;
  const a0 = start.getTime();
  const b0 = end.getTime();
  for (const slice of slices || []) {
    const a = Math.max(new Date(slice.start).getTime(), a0);
    const b = Math.min(new Date(slice.end).getTime(), b0);
    if (b > a) hours += (b - a) / HOUR_MS;
  }
  return hours;
}

function presentTicket(ticket) {
  const { slices, events, ...rest } = ticket;
  return rest;
}

function enrichTax(tax, { shifts = DEFAULT_SHIFTS, now = new Date(), timeZone = 'Africa/Lagos' } = {}) {
  if (!tax) return tax;
  const instant = now instanceof Date ? now : new Date(now);
  const week = weekRange(instant, timeZone);
  const tickets = (tax.tickets || []).map((ticket) => {
    const hoursThisWeek =
      ticket.slices && ticket.slices.length
        ? roundHours(hoursInRange(ticket.slices, week.start, week.through))
        : typeof ticket.hoursThisWeek === 'number'
          ? ticket.hoursThisWeek
          : ticket.hours;
    const row = {
      ...ticket,
      hoursThisWeek,
      nearMiss: ticket.events || ticket.handoffAt ? findNearMiss({ ...ticket }, { shifts, now: instant }) : ticket.nearMiss || null,
      overlap: computeOverlap({ ...ticket }, { shifts, now: instant }),
    };
    return presentTicket(row);
  });
  return {
    ...tax,
    tickets,
    week: {
      start: week.start.toISOString(),
      end: week.end.toISOString(),
      through: week.through.toISOString(),
      label: week.label,
    },
  };
}

function computeWeeklyReceipt({
  tax,
  overnight,
  shifts = DEFAULT_SHIFTS,
  now = new Date(),
  timeZone = 'Africa/Lagos',
} = {}) {
  const week = weekRange(now, timeZone);
  const tickets = (tax && tax.tickets) || [];
  const hasWeekly = tickets.some((ticket) => typeof ticket.hoursThisWeek === 'number');
  const lostRaw = hasWeekly
    ? tickets.reduce((sum, ticket) => sum + (Number(ticket.hoursThisWeek) || 0), 0)
    : (tax && tax.totalHours) || 0;
  const hoursLost = Math.round(lostRaw);
  const hoursSaved = overnight ? Math.round(Number(overnight.hoursSaved) || 0) : 0;
  const nearMisses = tickets
    .filter((ticket) => ticket.nearMiss)
    .sort((a, b) => (b.hours || 0) - (a.hours || 0))
    .slice(0, 3)
    .map((ticket) => ticket.nearMiss);
  const cityPair =
    Array.isArray(shifts) && shifts.length >= 2 ? `${shifts[0].name} → ${shifts[1].name}` : '';
  const headline =
    hoursLost || hoursSaved
      ? `This week: ${formatHours(hoursLost)} lost to the time-zone gap, ${formatHours(hoursSaved)} saved overnight.`
      : 'No time-zone tax or overnight savings on this week’s receipt.';
  return {
    weekStart: week.start.toISOString(),
    weekEnd: week.end.toISOString(),
    through: week.through.toISOString(),
    weekLabel: week.label,
    cityPair,
    hoursLost,
    hoursSaved,
    headline,
    nearMisses,
    simulated: Boolean(tax && tax.simulated),
    disclaimer: (tax && tax.disclaimer) || null,
  };
}

function enrichBrief(brief, { shifts = DEFAULT_SHIFTS, now = new Date(), timeZone = 'Africa/Lagos' } = {}) {
  if (!brief) return brief;
  if (brief.timeZoneTax) {
    brief.timeZoneTax = enrichTax(brief.timeZoneTax, { shifts, now, timeZone });
  }
  brief.receipt = computeWeeklyReceipt({
    tax: brief.timeZoneTax,
    overnight: brief.overnight,
    shifts,
    now,
    timeZone,
  });
  return brief;
}

function taxMissingLiveFields(tax) {
  if (!tax) return true;
  const tickets = (tax.tickets || []).filter((ticket) => ticket.hours > 0);
  if (!tickets.length) return false;
  return tickets.some((ticket) => !Object.prototype.hasOwnProperty.call(ticket, 'handoffAt'));
}

module.exports = {
  weekRange,
  hoursInRange,
  enrichTax,
  computeWeeklyReceipt,
  enrichBrief,
  taxMissingLiveFields,
};
