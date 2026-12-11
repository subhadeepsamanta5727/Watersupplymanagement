const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const SupplierTransaction = require('../models/SupplierTransaction');
const SupplierPayment = require('../models/SupplierPayment');
const Supplier = require('../models/Supplier');
const {
  getSupplierTransactions,
  createSupplier,
  createSupplierTransaction,
  createSupplierPayment,
  addSupplierPayment,
  renameSupplierTransactions,
  deleteSupplierTransactions,
  updateSupplierTransaction,
  deleteSupplierTransaction
} = require('../controllers/supplierTransactionController');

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

test('supplier payment history accepts signed adjustments but not negative payments', () => {
  const transactionData = {
    vendorId: new mongoose.Types.ObjectId(),
    supplierName: 'Clear Water',
    totalAmount: 100,
    amountPaid: 50
  };
  const adjustment = new SupplierTransaction({
    ...transactionData,
    payments: [{ amount: -10, type: 'adjustment' }]
  });
  const negativePayment = new SupplierTransaction({
    ...transactionData,
    payments: [{ amount: -10, type: 'payment' }]
  });

  assert.equal(adjustment.validateSync(), undefined);
  assert.ok(negativePayment.validateSync().errors['payments.0.amount']);
});

test('supplier bill records financial details without inventory fields', async () => {
  const originalCreate = SupplierTransaction.create;
  const vendorId = new mongoose.Types.ObjectId();
  let createdData;
  const createdId = new mongoose.Types.ObjectId();
  SupplierTransaction.create = async (data) => {
    createdData = data;
    return { toObject: () => ({ ...data, _id: createdId }) };
  };

  try {
    const response = createResponse();
    await createSupplierTransaction({
      user: { _id: vendorId },
      body: {
        supplierName: '  Clear Water  ',
        invoiceNumber: 'INV-10',
        transactionDate: '2026-12-10',
        totalAmount: '1000',
        amountPaid: '250',
        paymentMethod: 'upi'
      }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.data.supplierName, 'Clear Water');
    assert.equal(response.body.data.amountPaid, 250);
    assert.equal(response.body.data.balanceAmount, 750);
    assert.equal(response.body.data.id, String(createdId));
    assert.equal(createdData.payments.length, 1);
    assert.equal('productId' in createdData, false);
    assert.equal('quantity' in createdData, false);
  } finally {
    SupplierTransaction.create = originalCreate;
  }
});

test('supplier transaction list includes separate supplier-level payments', async () => {
  const originalTransactionFind = SupplierTransaction.find;
  const originalPaymentFind = SupplierPayment.find;
  const originalSupplierFind = Supplier.find;
  const transactionId = new mongoose.Types.ObjectId();
  const paymentId = new mongoose.Types.ObjectId();
  const supplierId = new mongoose.Types.ObjectId();
  const vendorId = new mongoose.Types.ObjectId();
  SupplierTransaction.find = () => ({
    sort: async () => [{
      toObject: () => ({
        _id: transactionId,
        supplierName: 'Clear Water',
        totalAmount: 100,
        amountPaid: 20
      })
    }]
  });
  SupplierPayment.find = () => ({
    sort: async () => [{
      toObject: () => ({
        _id: paymentId,
        supplierName: 'Clear Water',
        amount: 10,
        paymentMethod: 'upi'
      })
    }]
  });
  Supplier.find = () => ({
    sort: async () => [{
      toObject: () => ({
        _id: supplierId,
        name: 'New Supplier',
        nameKey: 'new supplier'
      })
    }]
  });

  try {
    const response = createResponse();
    await getSupplierTransactions({ user: { _id: vendorId } }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.data[0].id, String(transactionId));
    assert.equal(response.body.supplierPayments[0].id, String(paymentId));
    assert.equal(response.body.supplierPayments[0].amount, 10);
    assert.equal(response.body.suppliers[0].id, String(supplierId));
    assert.equal(response.body.suppliers[0].name, 'New Supplier');
  } finally {
    SupplierTransaction.find = originalTransactionFind;
    SupplierPayment.find = originalPaymentFind;
    Supplier.find = originalSupplierFind;
  }
});

test('supplier profile can be added without creating a transaction', async () => {
  const originalSupplierFindOne = Supplier.findOne;
  const originalTransactionFindOne = SupplierTransaction.findOne;
  const originalPaymentFindOne = SupplierPayment.findOne;
  const originalSupplierCreate = Supplier.create;
  const vendorId = new mongoose.Types.ObjectId();
  const supplierId = new mongoose.Types.ObjectId();
  let createdData;
  Supplier.findOne = async () => null;
  SupplierTransaction.findOne = async () => null;
  SupplierPayment.findOne = async () => null;
  Supplier.create = async (data) => {
    createdData = data;
    return { toObject: () => ({ ...data, _id: supplierId }) };
  };

  try {
    const response = createResponse();
    await createSupplier({
      user: { _id: vendorId },
      body: { supplierName: '  Clear Water  ' }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.data.name, 'Clear Water');
    assert.equal(response.body.data.id, String(supplierId));
    assert.equal(createdData.vendorId, vendorId);
    assert.equal(createdData.nameKey, 'clear water');
  } finally {
    Supplier.findOne = originalSupplierFindOne;
    SupplierTransaction.findOne = originalTransactionFindOne;
    SupplierPayment.findOne = originalPaymentFindOne;
    Supplier.create = originalSupplierCreate;
  }
});

test('supplier bill rejects an initial payment above the total', async () => {
  const originalCreate = SupplierTransaction.create;
  let createCalled = false;
  SupplierTransaction.create = async () => {
    createCalled = true;
  };

  try {
    const response = createResponse();
    await createSupplierTransaction({
      user: { _id: new mongoose.Types.ObjectId() },
      body: { supplierName: 'Clear Water', totalAmount: 100, amountPaid: 101 }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(createCalled, false);
  } finally {
    SupplierTransaction.create = originalCreate;
  }
});

test('supplier-level payment applies to the overall balance without changing bill payments', async () => {
  const originalTransactionFind = SupplierTransaction.find;
  const originalPaymentFind = SupplierPayment.find;
  const originalPaymentCreate = SupplierPayment.create;
  const vendorId = new mongoose.Types.ObjectId();
  const paymentId = new mongoose.Types.ObjectId();
  let createdData;
  SupplierTransaction.find = async (filter) => {
    assert.deepEqual(filter, { vendorId, supplierName: 'Clear Water' });
    return [{ totalAmount: 100, amountPaid: 20 }];
  };
  SupplierPayment.find = async () => [{ amount: 10 }];
  SupplierPayment.create = async (data) => {
    createdData = data;
    return { toObject: () => ({ ...data, _id: paymentId }) };
  };

  try {
    const response = createResponse();
    await createSupplierPayment({
      user: { _id: vendorId },
      body: {
        supplierName: 'Clear Water',
        amount: 30,
        paymentDate: '2026-12-10',
        paymentMethod: 'upi'
      }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.data.id, String(paymentId));
    assert.equal(createdData.vendorId, vendorId);
    assert.equal(createdData.supplierName, 'Clear Water');
    assert.equal(createdData.amount, 30);
    assert.equal(createdData.paymentMethod, 'upi');
  } finally {
    SupplierTransaction.find = originalTransactionFind;
    SupplierPayment.find = originalPaymentFind;
    SupplierPayment.create = originalPaymentCreate;
  }
});

test('supplier-level payment rejects amounts above the overall outstanding balance', async () => {
  const originalTransactionFind = SupplierTransaction.find;
  const originalPaymentFind = SupplierPayment.find;
  const originalPaymentCreate = SupplierPayment.create;
  let createCalled = false;
  SupplierTransaction.find = async () => [{ totalAmount: 100, amountPaid: 20 }];
  SupplierPayment.find = async () => [{ amount: 10 }];
  SupplierPayment.create = async () => {
    createCalled = true;
  };

  try {
    const response = createResponse();
    await createSupplierPayment({
      user: { _id: new mongoose.Types.ObjectId() },
      body: {
        supplierName: 'Clear Water',
        amount: 71,
        paymentDate: '2026-12-10',
        paymentMethod: 'cash'
      }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(createCalled, false);
  } finally {
    SupplierTransaction.find = originalTransactionFind;
    SupplierPayment.find = originalPaymentFind;
    SupplierPayment.create = originalPaymentCreate;
  }
});

test('supplier rename updates every matching transaction within the vendor account', async () => {
  const originalUpdateMany = SupplierTransaction.updateMany;
  const originalSupplierPaymentUpdateMany = SupplierPayment.updateMany;
  const originalTransactionFindOne = SupplierTransaction.findOne;
  const originalSupplierPaymentFindOne = SupplierPayment.findOne;
  const originalSupplierFindOne = Supplier.findOne;
  const originalSupplierCreate = Supplier.create;
  const vendorId = new mongoose.Types.ObjectId();
  let filter;
  let update;
  let createdSupplier;
  Supplier.findOne = async () => null;
  SupplierTransaction.findOne = async () => null;
  SupplierPayment.findOne = async () => null;
  SupplierTransaction.updateMany = async (query, changes) => {
    filter = query;
    update = changes;
    return { matchedCount: 2, modifiedCount: 2 };
  };
  SupplierPayment.updateMany = async () => ({ matchedCount: 0, modifiedCount: 0 });
  Supplier.create = async (supplier) => {
    createdSupplier = supplier;
  };

  try {
    const response = createResponse();
    await renameSupplierTransactions({
      user: { _id: vendorId },
      body: { supplierName: 'Old Name', newSupplierName: 'New Name' }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(filter, { vendorId, supplierName: /^Old Name$/i });
    assert.deepEqual(update, { $set: { supplierName: 'New Name' } });
    assert.equal(createdSupplier.name, 'New Name');
    assert.equal(createdSupplier.nameKey, 'new name');
  } finally {
    SupplierTransaction.updateMany = originalUpdateMany;
    SupplierPayment.updateMany = originalSupplierPaymentUpdateMany;
    SupplierTransaction.findOne = originalTransactionFindOne;
    SupplierPayment.findOne = originalSupplierPaymentFindOne;
    Supplier.findOne = originalSupplierFindOne;
    Supplier.create = originalSupplierCreate;
  }
});

test('supplier delete removes matching transactions only for the current vendor', async () => {
  const originalDeleteMany = SupplierTransaction.deleteMany;
  const originalSupplierPaymentDeleteMany = SupplierPayment.deleteMany;
  const originalSupplierDeleteOne = Supplier.deleteOne;
  const vendorId = new mongoose.Types.ObjectId();
  let filter;
  SupplierTransaction.deleteMany = async (query) => {
    filter = query;
    return { deletedCount: 2 };
  };
  SupplierPayment.deleteMany = async () => ({ deletedCount: 1 });
  Supplier.deleteOne = async () => ({ deletedCount: 0 });

  try {
    const response = createResponse();
    await deleteSupplierTransactions({
      user: { _id: vendorId },
      body: { supplierName: 'Clear Water' }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(filter, { vendorId, supplierName: /^Clear Water$/i });
    assert.equal(response.body.deletedCount, 3);
  } finally {
    SupplierTransaction.deleteMany = originalDeleteMany;
    SupplierPayment.deleteMany = originalSupplierPaymentDeleteMany;
    Supplier.deleteOne = originalSupplierDeleteOne;
  }
});

test('supplier delete removes a standalone profile without ledger activity', async () => {
  const originalTransactionDeleteMany = SupplierTransaction.deleteMany;
  const originalPaymentDeleteMany = SupplierPayment.deleteMany;
  const originalSupplierDeleteOne = Supplier.deleteOne;
  SupplierTransaction.deleteMany = async () => ({ deletedCount: 0 });
  SupplierPayment.deleteMany = async () => ({ deletedCount: 0 });
  Supplier.deleteOne = async () => ({ deletedCount: 1 });

  try {
    const response = createResponse();
    await deleteSupplierTransactions({
      user: { _id: new mongoose.Types.ObjectId() },
      body: { supplierName: 'New Supplier' }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.deletedCount, 1);
  } finally {
    SupplierTransaction.deleteMany = originalTransactionDeleteMany;
    SupplierPayment.deleteMany = originalPaymentDeleteMany;
    Supplier.deleteOne = originalSupplierDeleteOne;
  }
});

test('supplier payment is vendor-scoped and increments paid amount atomically', async () => {
  const originalFindOneAndUpdate = SupplierTransaction.findOneAndUpdate;
  const transactionId = new mongoose.Types.ObjectId();
  const vendorId = new mongoose.Types.ObjectId();
  let filter;
  let update;
  SupplierTransaction.findOneAndUpdate = async (query, changes) => {
    filter = query;
    update = changes;
    return {
      toObject: () => ({
        _id: transactionId,
        vendorId,
        totalAmount: 100,
        amountPaid: 65,
        payments: [{ amount: 65 }]
      })
    };
  };

  try {
    const response = createResponse();
    await addSupplierPayment({
      params: { transactionId: transactionId.toString() },
      user: { _id: vendorId },
      body: {
        amount: 25,
        paymentDate: '2026-12-10',
        paymentMethod: 'cash'
      }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.data.balanceAmount, 35);
    assert.equal(filter.vendorId, vendorId);
    assert.equal(update.$inc.amountPaid, 25);
    assert.equal(update.$push.payments.amount, 25);
  } finally {
    SupplierTransaction.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test('supplier transaction update is vendor-scoped and preserves payments', async () => {
  const originalFindOne = SupplierTransaction.findOne;
  const originalFindOneAndUpdate = SupplierTransaction.findOneAndUpdate;
  const transactionId = new mongoose.Types.ObjectId();
  const vendorId = new mongoose.Types.ObjectId();
  let filter;
  let update;
  SupplierTransaction.findOne = async () => ({
    totalAmount: 100,
    amountPaid: 65
  });
  SupplierTransaction.findOneAndUpdate = async (query, changes) => {
    filter = query;
    update = changes;
    return {
      toObject: () => ({
        _id: transactionId,
        vendorId,
        totalAmount: 120,
        amountPaid: 65,
        payments: [{ amount: 65 }]
      })
    };
  };

  try {
    const response = createResponse();
    await updateSupplierTransaction({
      params: { transactionId: transactionId.toString() },
      user: { _id: vendorId },
      body: { totalAmount: 120, notes: 'Revised bill' }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.data.balanceAmount, 55);
    assert.equal(filter.vendorId, vendorId);
    assert.deepEqual(update.$set, { totalAmount: 120, notes: 'Revised bill' });
    assert.equal('$push' in update, false);
  } finally {
    SupplierTransaction.findOne = originalFindOne;
    SupplierTransaction.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test('editing paid amount records a signed payment-history adjustment', async () => {
  const originalFindOne = SupplierTransaction.findOne;
  const originalFindOneAndUpdate = SupplierTransaction.findOneAndUpdate;
  const transactionId = new mongoose.Types.ObjectId();
  const vendorId = new mongoose.Types.ObjectId();
  const changes = [];
  SupplierTransaction.findOne = async () => ({
    totalAmount: 100,
    amountPaid: 65
  });
  SupplierTransaction.findOneAndUpdate = async (filter, update) => {
    changes.push({ filter, update });
    const amountPaid = update.$set.amountPaid;
    return {
      toObject: () => ({
        _id: transactionId,
        vendorId,
        totalAmount: 100,
        amountPaid,
        payments: [update.$push.payments]
      })
    };
  };

  try {
    for (const amountPaid of [80, 50]) {
      const response = createResponse();
      await updateSupplierTransaction({
        params: { transactionId: transactionId.toString() },
        user: { _id: vendorId },
        body: { amountPaid }
      }, response);

      assert.equal(response.statusCode, 200);
      assert.equal(response.body.data.amountPaid, amountPaid);
      assert.equal(response.body.data.balanceAmount, 100 - amountPaid);
      const lastChange = changes[changes.length - 1];
      assert.equal(lastChange.filter.vendorId, vendorId);
      assert.equal(lastChange.update.$push.payments.amount, amountPaid - 65);
      assert.equal(lastChange.update.$push.payments.type, 'adjustment');
    }
  } finally {
    SupplierTransaction.findOne = originalFindOne;
    SupplierTransaction.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test('supplier transaction delete is scoped to the current vendor', async () => {
  const originalFindOneAndDelete = SupplierTransaction.findOneAndDelete;
  const transactionId = new mongoose.Types.ObjectId();
  const vendorId = new mongoose.Types.ObjectId();
  let filter;
  SupplierTransaction.findOneAndDelete = async (query) => {
    filter = query;
    return { _id: transactionId };
  };

  try {
    const response = createResponse();
    await deleteSupplierTransaction({
      params: { transactionId: transactionId.toString() },
      user: { _id: vendorId }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(filter.vendorId, vendorId);
  } finally {
    SupplierTransaction.findOneAndDelete = originalFindOneAndDelete;
  }
});
