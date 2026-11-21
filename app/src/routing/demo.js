'use strict';

const { DEFAULT_PEOPLE } = require('../tax/compute');

const ALEX = DEFAULT_PEOPLE.find((p) => p.displayName === 'Alex Chen');
const TOLU = DEFAULT_PEOPLE.find((p) => p.displayName === 'Tolu Adebayo');

/**
 * Closed tickets that are not on the live board. Jira cannot backdate a
 * Done history, so these stamps exist only as Orbit demo knowledge.
 */
const DEMO_CLOSED = [
  {
    person: ALEX,
    closed: [
      { key: 'SUN-18', summary: 'Renew staging TLS certificate' },
      { key: 'SUN-19', summary: 'Certificate rotation for staging' },
      { key: 'SUN-21', summary: 'Fix expired staging cert chain' },
      { key: 'SUN-15', summary: 'Client copy for billing email' },
      { key: 'SUN-16', summary: 'Waiting on legal copy from the client' },
    ],
  },
  {
    person: TOLU,
    closed: [
      { key: 'SUN-12', summary: 'Typography scale tokens' },
      { key: 'SUN-13', summary: 'Heading typography tokens' },
      { key: 'SUN-14', summary: 'Button typography tokens' },
    ],
  },
];

const KNOWLEDGE_DISCLAIMER =
  'Demo knowledge is reconstructed. Closed-ticket history used for routing is seeded, because Jira cannot backdate a Done changelog.';

module.exports = {
  DEMO_CLOSED,
  KNOWLEDGE_DISCLAIMER,
};
