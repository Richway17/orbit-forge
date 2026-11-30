const H = 3600000;

/**
 * Hours waited, moving forward once a minute while a ticket still waits on a
 * city that is asleep. Each ticket stops counting when its city wakes, so the
 * card, the meter and the note always show the same figure.
 */
export function liveCostHours(cost, at) {
  if (!cost) return 0;
  const t0 = Date.parse(cost.computedAt);
  const t = Math.floor((at instanceof Date ? at.getTime() : Number(at)) / 60000) * 60000;
  let extra = 0;
  if (Number.isFinite(t0)) {
    for (const w of cost.waitingNow || []) {
      const until = w.until ? Date.parse(w.until) : t0 + 2 * H;
      extra += Math.max(0, Math.min(t, until) - t0) / H;
    }
  }
  return Math.round((cost.hours + extra) * 10) / 10;
}

const COST_LINE = /(: )\d+(?:\.\d+)? h waited on a sleeping city/;

/** Keep the note's cost line on the live figure without touching anything the user wrote. */
export function withLiveCost(text, hours) {
  if (!text || !Number.isFinite(hours)) return text;
  return text.replace(COST_LINE, `$1${hours} h waited on a sleeping city`);
}
