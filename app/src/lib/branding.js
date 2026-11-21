'use strict';

const RELAY_NAME = /\bRelay\b/;

function containsRelay(text) {
  return typeof text === 'string' && RELAY_NAME.test(text);
}

function replaceRelayBranding(text) {
  if (text == null) return text;
  return String(text).replace(/\bRelay\b/g, 'Orbit');
}

module.exports = {
  containsRelay,
  replaceRelayBranding,
};
