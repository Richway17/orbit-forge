'use strict';

// Implemented after the user approved going more creative.
const { computeHandoffScore } = require('./score');
const { buildAcceptance } = require('./baton');

module.exports = {
  computeHandoffScore,
  buildAcceptance,
};
