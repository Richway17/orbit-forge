'use strict';

function batonKey(projectKey, outgoingEndedAt) {
  return `baton:${String(projectKey).toUpperCase()}:${outgoingEndedAt || 'current'}`;
}

function issueKeysFromBrief(brief) {
  if (!brief) return [];
  const keys = new Set();
  for (const item of brief.finishThese || []) if (item.key) keys.add(item.key);
  for (const item of brief.agedBlockers || []) if (item.key) keys.add(item.key);
  for (const item of brief.first15 || []) if (item.key) keys.add(item.key);
  for (const item of brief.doNotReopen || []) if (item.issueKey) keys.add(item.issueKey);
  return [...keys];
}

function buildAcceptance({ projectKey, brief, accountId, displayName, now = new Date(), verdict = 'confirmed', reason = null }) {
  const at = now instanceof Date ? now : new Date(now);
  const outgoing = (brief && brief.outgoingShift) || {};
  const incoming = (brief && brief.incomingShift) || {};
  return {
    projectKey: String(projectKey).toUpperCase(),
    acceptedAt: at.toISOString(),
    acceptedBy: {
      accountId: accountId || null,
      displayName: displayName || null,
    },
    outgoingShift: { id: outgoing.id, name: outgoing.name, endedAt: outgoing.endedAt },
    incomingShift: { id: incoming.id, name: incoming.name, startsAt: incoming.startsAt },
    issueKeys: issueKeysFromBrief(brief),
    verdict: verdict === 'flagged' ? 'flagged' : 'confirmed',
    reason: reason || null,
    comment: `${incoming.name || 'Incoming shift'} accepted the baton from ${outgoing.name || 'the outgoing shift'}.`,
  };
}

module.exports = {
  batonKey,
  issueKeysFromBrief,
  buildAcceptance,
};
