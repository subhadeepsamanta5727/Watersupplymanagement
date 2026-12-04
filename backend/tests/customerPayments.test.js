const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Payment = require('../models/Payment');
const VendorCustomer = require('../models/VendorCustomer');
const { recordPayment } = require('../controllers/orderController');

const createResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  }
});

test('rejects invalid customer payment amounts and methods', async () => {
  const originalStartSession = mongoose.startSession;
  let sessionStarted = false;
  mongoose.startSession = async () => {
    sessionStarted = true;
    throw new Error('A session should not be started for invalid input');
  };

  try {
    for (const body of [
      { amount: 0 },
      { amount: -1 },
      { amount: 'not-a-number' },
      { amount: 10, paymentMethod: 'cheque' }
    ]) {
      const res = createResponse();
      await recordPayment({
        body: { customerId: new mongoose.Types.ObjectId().toString(), ...body },
        user: { _id: new mongoose.Types.ObjectId() }
      }, res);

      assert.equal(res.statusCode, 400);
      assert.equal(res.body.success, false);
    }

    assert.equal(sessionStarted, false);
  } finally {
    mongoose.startSession = originalStartSession;
  }
});

test('records payment and updates customer balance in the same transaction', async () => {
  const originals = {
    startSession: mongoose.startSession,
    findOne: VendorCustomer.findOne,
    create: Payment.create
  };
  const customerId = new mongoose.Types.ObjectId();
  const vendorId = new mongoose.Types.ObjectId();
  const payment = { _id: new mongoose.Types.ObjectId(), amount: 40 };
  let transactionActive = false;
  let createdWithSession = false;
  let savedWithSession = false;
  let sessionEnded = false;
  const relation = {
    balance: 100,
    async save(options) {
      savedWithSession = transactionActive && options.session === session;
    }
  };
  const session = {
    async withTransaction(callback) {
      transactionActive = true;
      try {
        await callback();
      } finally {
        transactionActive = false;
      }
    },
    async endSession() {
      sessionEnded = true;
    }
  };

  mongoose.startSession = async () => session;
  VendorCustomer.findOne = () => ({
    session: async (currentSession) => {
      assert.equal(currentSession, session);
      return relation;
    }
  });
  Payment.create = async (documents, options) => {
    createdWithSession = transactionActive && options.session === session;
    assert.equal(documents[0].amount, 40);
    return [payment];
  };

  try {
    const res = createResponse();
    await recordPayment({
      body: { customerId: customerId.toString(), amount: '40', paymentMethod: 'cash' },
      user: { _id: vendorId }
    }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.data, payment);
    assert.equal(relation.balance, 60);
    assert.equal(createdWithSession, true);
    assert.equal(savedWithSession, true);
    assert.equal(sessionEnded, true);
  } finally {
    mongoose.startSession = originals.startSession;
    VendorCustomer.findOne = originals.findOne;
    Payment.create = originals.create;
  }
});
