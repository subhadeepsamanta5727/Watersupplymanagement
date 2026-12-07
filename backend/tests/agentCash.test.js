const test = require('node:test');
const assert = require('node:assert/strict');
const { validateAgentPaymentCollection } = require('../utils/agentCash');

test('agent can collect the order amount when the customer has advance', () => {
  assert.equal(validateAgentPaymentCollection('cash', 420, 420, 0), 420);
});

test('agent can collect more than the order amount as additional advance', () => {
  assert.equal(validateAgentPaymentCollection('online', 520, 420, 0), 520);
});

test('due payment remains zero without being blocked by advance', () => {
  assert.equal(validateAgentPaymentCollection('due', 0, 420, -420), 0);
});
