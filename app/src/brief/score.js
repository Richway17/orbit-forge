'use strict';

/**
 * Handoff Score (0–100) for the outgoing shift.
 *
 *   blockers flagged  — up to 35  (blocked work is visible on the brief)
 *   notes written     — up to 40  (decisions and almost-done items have context)
 *   stale items       — up to 25  (fewer aging blockers is better)
 */
const WEIGHTS = {
  blockersFlagged: 35,
  notesWritten: 40,
  staleItems: 25,
};

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function computeHandoffScore({ brief, issues = [] } = {}) {
  const finish = (brief && brief.finishThese) || [];
  const decisions = (brief && brief.doNotReopen) || [];
  const aged = (brief && brief.agedBlockers) || [];

  const blockedIssues = issues.filter((issue) => {
    const labels = (issue.labels || []).map((l) => String(l).toLowerCase());
    const status = String(
      (issue.status && issue.status.name) || issue.status || ''
    ).toLowerCase();
    const cat =
      (issue.status && issue.status.statusCategory && issue.status.statusCategory.key) ||
      issue.statusCategory;
    if (String(cat).toLowerCase() === 'done') return false;
    return (
      labels.includes('blocked') ||
      labels.includes('relay-aged') ||
      status === 'blocked' ||
      issue.flagged === true
    );
  });

  let blockersFlagged = WEIGHTS.blockersFlagged;
  let blockersDetail = 'No open blockers — clean handoff.';
  if (blockedIssues.length) {
    const flaggedKeys = new Set(aged.map((item) => item.key));
    const flagged = blockedIssues.filter((issue) => flaggedKeys.has(issue.key)).length;
    const ratio = flagged / blockedIssues.length;
    blockersFlagged = Math.round(WEIGHTS.blockersFlagged * ratio);
    blockersDetail =
      flagged === blockedIssues.length
        ? `All ${blockedIssues.length} blocker${blockedIssues.length === 1 ? '' : 's'} flagged on the brief.`
        : `${flagged} of ${blockedIssues.length} blockers flagged on the brief.`;
  }

  const notedFinish = finish.filter(
    (item) => (item.reasons && item.reasons.length) || item.score
  ).length;
  const notedDecisions = decisions.filter((item) => item.quote || item.source).length;
  const noteSlots = finish.length + decisions.length;
  let notesWritten = 0;
  let notesDetail = 'No almost-done work or locked decisions to annotate.';
  if (noteSlots > 0) {
    const noted = notedFinish + notedDecisions;
    notesWritten = Math.round(WEIGHTS.notesWritten * (noted / noteSlots));
    notesDetail = `${noted} of ${noteSlots} handoff items have a note or locked decision.`;
  } else {
    // Quiet shift with no baton items — notes aren't missing, they're unnecessary.
    notesWritten = WEIGHTS.notesWritten;
    notesDetail = 'Quiet shift — no handoff notes were needed.';
  }

  const staleCount = aged.length;
  const stalePenalty = Math.min(WEIGHTS.staleItems, staleCount * 8);
  const staleItems = WEIGHTS.staleItems - stalePenalty;
  const staleDetail =
    staleCount === 0
      ? 'No stale blockers aged overnight.'
      : `${staleCount} stale item${staleCount === 1 ? '' : 's'} aged overnight.`;

  const score = clamp(blockersFlagged + notesWritten + staleItems, 0, 100);
  const label = score >= 80 ? 'Strong' : score >= 55 ? 'Steady' : 'Needs work';

  return {
    score,
    label,
    breakdown: [
      { key: 'blockersFlagged', name: 'Blockers flagged', points: blockersFlagged, max: WEIGHTS.blockersFlagged, detail: blockersDetail },
      { key: 'notesWritten', name: 'Notes written', points: notesWritten, max: WEIGHTS.notesWritten, detail: notesDetail },
      { key: 'staleItems', name: 'Stale items', points: staleItems, max: WEIGHTS.staleItems, detail: staleDetail },
    ],
  };
}

function taxQualityScore({ receipt, tax } = {}) {
  const lost = receipt && typeof receipt.hoursLost === 'number'
    ? receipt.hoursLost
    : tax
      ? Math.round(Number(tax.totalHours) || 0)
      : 0;
  const saved = receipt && typeof receipt.hoursSaved === 'number' ? receipt.hoursSaved : 0;
  if (!lost && !saved) return 100;
  if (saved >= lost) return 100;
  return clamp(Math.round((100 * saved) / Math.max(lost, 1)), 0, 100);
}

function validationQualityScore(verdict) {
  if (verdict === 'confirmed') return 100;
  if (verdict === 'flagged') return 25;
  return null;
}

function scoreLabel(score) {
  return score >= 80 ? 'Strong' : score >= 55 ? 'Steady' : 'Needs work';
}

/**
 * Combine brief readiness, time-zone tax recovered, and the next shift's
 * confirmation or flag. When the incoming shift has not yet accepted the
 * baton, validation is omitted and the score is marked provisional.
 */
function combineHandoffScore({ readiness, receipt, tax, baton, incomingName } = {}) {
  const ready = readiness && typeof readiness.score === 'number' ? readiness : { score: 0, label: 'Needs work', breakdown: [] };
  const taxScore = taxQualityScore({ receipt, tax });
  const verdict = baton && baton.verdict ? baton.verdict : null;
  const validationScore = validationQualityScore(verdict);
  const city = incomingName || (baton && baton.incomingShift && baton.incomingShift.name) || 'the incoming shift';

  const readinessPoints = Math.round((45 * (Number(ready.score) || 0)) / 100);
  const taxPoints = Math.round((25 * taxScore) / 100);

  let score;
  let statusCopy;
  let validated = false;
  if (validationScore == null) {
    score = clamp(Math.round((45 * (Number(ready.score) || 0) + 25 * taxScore) / 70), 0, 100);
    statusCopy = `Provisional — awaiting ${city}`;
  } else {
    const validationPoints = Math.round((30 * validationScore) / 100);
    score = clamp(readinessPoints + taxPoints + validationPoints, 0, 100);
    validated = true;
    statusCopy = verdict === 'flagged' ? `Flagged by ${city}` : `Validated by ${city}`;
  }

  const breakdown = [
    { key: 'readiness', name: 'Brief readiness', points: readinessPoints, max: 45, detail: ready.label || '' },
    { key: 'tax', name: 'Tax recovered', points: taxPoints, max: 25, detail: taxScore === 100 ? 'Overnight answers covered the week’s tax.' : 'Hours saved did not yet cover hours lost.' },
    validationScore == null
      ? { key: 'validation', name: 'Next-shift check', points: 0, max: 30, detail: `Awaiting ${city}.` }
      : { key: 'validation', name: 'Next-shift check', points: Math.round((30 * validationScore) / 100), max: 30, detail: statusCopy },
  ];

  return {
    score,
    label: scoreLabel(score),
    validated,
    verdict,
    statusCopy,
    breakdown,
    readiness: ready,
    taxScore,
    validationScore,
  };
}

module.exports = {
  WEIGHTS,
  computeHandoffScore,
  taxQualityScore,
  validationQualityScore,
  combineHandoffScore,
};
