const mongoose = require('mongoose');
const SupplierTransaction = require('../models/SupplierTransaction');
const SupplierPayment = require('../models/SupplierPayment');
const Supplier = require('../models/Supplier');
const { parseExpenseDate } = require('../utils/profitLoss');

const roundMoney = (value) => Math.round(value * 100) / 100;
const paymentMethods = ['cash', 'bank_transfer', 'upi', 'cheque', 'other'];

const presentTransaction = (transaction) => {
  const data = transaction.toObject ? transaction.toObject() : transaction;
  const amountPaid = Number(data.amountPaid || 0);
  return {
    ...data,
    id: data._id ? String(data._id) : data.id,
    balanceAmount: Math.max(Number(data.totalAmount || 0) - amountPaid, 0)
  };
};

const presentSupplierPayment = (payment) => {
  const data = payment.toObject ? payment.toObject() : payment;
  return {
    ...data,
    id: data._id ? String(data._id) : data.id
  };
};

const presentSupplier = (supplier) => {
  const data = supplier.toObject ? supplier.toObject() : supplier;
  return {
    ...data,
    id: data._id ? String(data._id) : data.id
  };
};

const parseDate = (value) => {
  if (value === undefined) return new Date();
  return parseExpenseDate(value);
};

const normalizeText = (value) => typeof value === 'string' ? value.trim() : '';
const normalizeSupplierKey = (value) => normalizeText(value).toLowerCase();
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const supplierNameFilter = (vendorId, supplierName) => ({
  vendorId,
  supplierName: new RegExp(`^${escapeRegex(supplierName)}$`, 'i')
});

exports.getSupplierTransactions = async (req, res) => {
  try {
    const [transactions, supplierPayments, suppliers] = await Promise.all([
      SupplierTransaction.find({ vendorId: req.user._id }).sort({ transactionDate: -1, createdAt: -1 }),
      SupplierPayment.find({ vendorId: req.user._id }).sort({ paymentDate: -1, createdAt: -1 }),
      Supplier.find({ vendorId: req.user._id }).sort({ name: 1 })
    ]);

    res.status(200).json({
      success: true,
      count: transactions.length,
      data: transactions.map(presentTransaction),
      supplierPayments: supplierPayments.map(presentSupplierPayment),
      suppliers: suppliers.map(presentSupplier)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createSupplier = async (req, res) => {
  try {
    const supplierName = normalizeText((req.body || {}).supplierName);
    const phone = normalizeText((req.body || {}).phone);
    const address = normalizeText((req.body || {}).address);
    if (!supplierName || supplierName.length > 120) {
      return res.status(400).json({
        success: false,
        message: 'Supplier name is required and must be 120 characters or fewer'
      });
    }

    const vendorId = req.user._id;
    const nameKey = normalizeSupplierKey(supplierName);
    const existingSupplierName = new RegExp(`^${escapeRegex(supplierName)}$`, 'i');
    const [existingSupplier, existingTransaction, existingPayment] = await Promise.all([
      Supplier.findOne({ vendorId, nameKey }),
      SupplierTransaction.findOne({ vendorId, supplierName: existingSupplierName }),
      SupplierPayment.findOne({ vendorId, supplierName: existingSupplierName })
    ]);
    if (existingSupplier || existingTransaction || existingPayment) {
      return res.status(409).json({ success: false, message: 'A supplier with this name already exists' });
    }

    const supplier = await Supplier.create({ vendorId, name: supplierName, nameKey, phone, address });
    res.status(201).json({
      success: true,
      message: 'Supplier added successfully',
      data: presentSupplier(supplier)
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'A supplier with this name already exists' });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.renameSupplierTransactions = async (req, res) => {
  try {
    const body = req.body || {};
    const supplierName = normalizeText(body.supplierName);
    const newSupplierName = normalizeText(body.newSupplierName) || supplierName;
    const hasPhone = Object.prototype.hasOwnProperty.call(body, 'phone');
    const hasAddress = Object.prototype.hasOwnProperty.call(body, 'address');
    const phone = hasPhone ? normalizeText(body.phone) : undefined;
    const address = hasAddress ? normalizeText(body.address) : undefined;
    if (!supplierName || supplierName.length > 120 || !newSupplierName || newSupplierName.length > 120) {
      return res.status(400).json({
        success: false,
        message: 'Current and new supplier names are required and must be 120 characters or fewer'
      });
    }

    const vendorId = req.user._id;
    const currentNameKey = normalizeSupplierKey(supplierName);
    const newNameKey = normalizeSupplierKey(newSupplierName);
    const currentProfile = await Supplier.findOne({ vendorId, nameKey: currentNameKey });
    if (currentNameKey !== newNameKey) {
      const newNameFilter = supplierNameFilter(vendorId, newSupplierName);
      const [existingProfile, existingTransaction, existingPayment] = await Promise.all([
        Supplier.findOne({ vendorId, nameKey: newNameKey }),
        SupplierTransaction.findOne(newNameFilter),
        SupplierPayment.findOne(newNameFilter)
      ]);
      if (existingProfile || existingTransaction || existingPayment) {
        return res.status(409).json({ success: false, message: 'A supplier with this name already exists' });
      }
    }

    const filter = supplierNameFilter(vendorId, supplierName);
    const update = { $set: { supplierName: newSupplierName } };
    const [transactionResult, paymentResult] = await Promise.all([
      SupplierTransaction.updateMany(filter, update),
      SupplierPayment.updateMany(filter, update)
    ]);
    const matchedRecords = transactionResult.matchedCount + paymentResult.matchedCount;
    if (!currentProfile && matchedRecords === 0) {
      return res.status(404).json({ success: false, message: 'Supplier not found' });
    }

    if (currentProfile) {
      const profileUpdates = { name: newSupplierName, nameKey: newNameKey };
      if (hasPhone) profileUpdates.phone = phone;
      if (hasAddress) profileUpdates.address = address;
      await Supplier.updateOne(
        { _id: currentProfile._id, vendorId },
        { $set: profileUpdates }
      );
    } else {
      await Supplier.create({
        vendorId,
        name: newSupplierName,
        nameKey: newNameKey,
        phone: phone || '',
        address: address || ''
      });
    }

    res.status(200).json({
      success: true,
      message: 'Supplier updated successfully'
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'A supplier with this name already exists' });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteSupplierTransactions = async (req, res) => {
  try {
    const supplierName = normalizeText((req.body || {}).supplierName);
    const phone = normalizeText((req.body || {}).phone);
    const address = normalizeText((req.body || {}).address);
    if (!supplierName || supplierName.length > 120) {
      return res.status(400).json({
        success: false,
        message: 'Supplier name is required and must be 120 characters or fewer'
      });
    }

    const vendorId = req.user._id;
    const filter = supplierNameFilter(vendorId, supplierName);
    const [transactionResult, paymentResult, supplierResult] = await Promise.all([
      SupplierTransaction.deleteMany(filter),
      SupplierPayment.deleteMany(filter),
      Supplier.deleteOne({ vendorId, nameKey: normalizeSupplierKey(supplierName) })
    ]);
    const deletedCount = transactionResult.deletedCount + paymentResult.deletedCount + supplierResult.deletedCount;
    if (deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'Supplier not found' });
    }

    res.status(200).json({
      success: true,
      message: 'Supplier and its transactions deleted successfully',
      deletedCount
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createSupplierTransaction = async (req, res) => {
  try {
    const body = req.body || {};
    const supplierName = normalizeText(body.supplierName);
    const invoiceNumber = normalizeText(body.invoiceNumber);
    const notes = normalizeText(body.notes);
    const totalAmount = roundMoney(Number(body.totalAmount));
    const amountPaid = roundMoney(Number(body.amountPaid || 0));
    const transactionDate = parseDate(body.transactionDate);

    if (!supplierName || supplierName.length > 120) {
      return res.status(400).json({
        success: false,
        message: 'Supplier name is required and must be 120 characters or fewer'
      });
    }
    if (invoiceNumber.length > 120) {
      return res.status(400).json({ success: false, message: 'Invoice number must be 120 characters or fewer' });
    }
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Total amount must be greater than zero' });
    }
    if (!Number.isFinite(amountPaid) || amountPaid < 0 || amountPaid > totalAmount) {
      return res.status(400).json({ success: false, message: 'Initial payment must be between zero and the total amount' });
    }
    if (notes.length > 500) {
      return res.status(400).json({ success: false, message: 'Notes must be 500 characters or fewer' });
    }
    if (!transactionDate) {
      return res.status(400).json({ success: false, message: 'Transaction date must be a valid calendar date' });
    }

    const paymentMethod = normalizeText(body.paymentMethod || 'cash');
    if (!paymentMethods.includes(paymentMethod)) {
      return res.status(400).json({ success: false, message: 'Select a valid payment method' });
    }

    const initialPayment = amountPaid > 0
      ? [{ amount: amountPaid, paymentDate: transactionDate, paymentMethod }]
      : [];
    const transaction = await SupplierTransaction.create({
      vendorId: req.user._id,
      supplierName,
      invoiceNumber,
      transactionDate,
      totalAmount,
      amountPaid,
      notes,
      payments: initialPayment
    });

    res.status(201).json({
      success: true,
      message: 'Supplier transaction recorded successfully',
      data: presentTransaction(transaction)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createSupplierPayment = async (req, res) => {
  try {
    const body = req.body || {};
    const supplierName = normalizeText(body.supplierName);
    const amount = roundMoney(Number(body.amount));
    const paymentDate = parseDate(body.paymentDate);
    const paymentMethod = normalizeText(body.paymentMethod || 'cash');

    if (!supplierName || supplierName.length > 120) {
      return res.status(400).json({
        success: false,
        message: 'Supplier name is required and must be 120 characters or fewer'
      });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Payment amount must be greater than zero' });
    }
    if (!paymentDate) {
      return res.status(400).json({ success: false, message: 'Payment date must be a valid calendar date' });
    }
    if (!paymentMethods.includes(paymentMethod)) {
      return res.status(400).json({ success: false, message: 'Select a valid payment method' });
    }

    const supplierFilter = { vendorId: req.user._id, supplierName };
    const [transactions, existingPayments] = await Promise.all([
      SupplierTransaction.find(supplierFilter),
      SupplierPayment.find(supplierFilter)
    ]);
    if (transactions.length === 0) {
      return res.status(404).json({ success: false, message: 'Supplier not found' });
    }

    const billsBalance = transactions.reduce(
      (balance, transaction) => balance + Math.max(Number(transaction.totalAmount || 0) - Number(transaction.amountPaid || 0), 0),
      0
    );
    const supplierPaymentsTotal = existingPayments.reduce(
      (total, payment) => total + Number(payment.amount || 0),
      0
    );
    const outstandingBalance = Math.max(billsBalance - supplierPaymentsTotal, 0);
    if (amount > outstandingBalance) {
      return res.status(400).json({
        success: false,
        message: 'Payment amount cannot exceed the supplier outstanding balance'
      });
    }

    const payment = await SupplierPayment.create({
      vendorId: req.user._id,
      supplierName,
      amount,
      paymentDate,
      paymentMethod
    });

    res.status(201).json({
      success: true,
      message: 'Supplier payment recorded successfully',
      data: presentSupplierPayment(payment)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateSupplierTransaction = async (req, res) => {
  try {
    const { transactionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(transactionId)) {
      return res.status(400).json({ success: false, message: 'Valid transaction ID is required' });
    }

    const body = req.body || {};
    const updates = {};
    if (body.supplierName !== undefined) {
      const supplierName = normalizeText(body.supplierName);
      if (!supplierName || supplierName.length > 120) {
        return res.status(400).json({
          success: false,
          message: 'Supplier name is required and must be 120 characters or fewer'
        });
      }
      updates.supplierName = supplierName;
    }
    if (body.invoiceNumber !== undefined) {
      const invoiceNumber = normalizeText(body.invoiceNumber);
      if (invoiceNumber.length > 120) {
        return res.status(400).json({ success: false, message: 'Invoice number must be 120 characters or fewer' });
      }
      updates.invoiceNumber = invoiceNumber;
    }
    if (body.notes !== undefined) {
      const notes = normalizeText(body.notes);
      if (notes.length > 500) {
        return res.status(400).json({ success: false, message: 'Notes must be 500 characters or fewer' });
      }
      updates.notes = notes;
    }
    if (body.transactionDate !== undefined) {
      const transactionDate = parseDate(body.transactionDate);
      if (!transactionDate) {
        return res.status(400).json({ success: false, message: 'Transaction date must be a valid calendar date' });
      }
      updates.transactionDate = transactionDate;
    }
    if (body.totalAmount !== undefined) {
      const totalAmount = roundMoney(Number(body.totalAmount));
      if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
        return res.status(400).json({ success: false, message: 'Total amount must be greater than zero' });
      }
      updates.totalAmount = totalAmount;
    }
    if (body.amountPaid !== undefined) {
      const amountPaid = roundMoney(Number(body.amountPaid));
      if (!Number.isFinite(amountPaid) || amountPaid < 0) {
        return res.status(400).json({ success: false, message: 'Amount paid must be a non-negative amount' });
      }
      updates.amountPaid = amountPaid;
    }

    const filter = { _id: transactionId, vendorId: req.user._id };
    const currentTransaction = await SupplierTransaction.findOne(filter);
    if (!currentTransaction) {
      return res.status(404).json({ success: false, message: 'Supplier transaction not found' });
    }

    const currentAmountPaid = Number(currentTransaction.amountPaid || 0);
    const finalTotalAmount = updates.totalAmount ?? Number(currentTransaction.totalAmount);
    const finalAmountPaid = updates.amountPaid ?? currentAmountPaid;
    if (finalAmountPaid > finalTotalAmount) {
      return res.status(400).json({
        success: false,
        message: 'Total amount cannot be less than the amount already paid'
      });
    }

    const financialUpdate = updates.totalAmount !== undefined || updates.amountPaid !== undefined;
    if (financialUpdate) {
      filter.amountPaid = currentTransaction.amountPaid;
      filter.totalAmount = currentTransaction.totalAmount;
    }

    const update = { $set: updates };
    if (updates.amountPaid !== undefined && updates.amountPaid !== currentAmountPaid) {
      update.$push = {
        payments: {
          amount: roundMoney(updates.amountPaid - currentAmountPaid),
          paymentDate: new Date(),
          paymentMethod: 'other',
          type: 'adjustment',
          notes: 'Paid amount adjustment from transaction editor'
        }
      };
    }

    const transaction = await SupplierTransaction.findOneAndUpdate(
      filter,
      update,
      { new: true, runValidators: true }
    );

    if (!transaction) {
      if (financialUpdate) {
        return res.status(409).json({
          success: false,
          message: 'Supplier transaction changed while you were editing it. Reload and try again.'
        });
      }
      return res.status(404).json({ success: false, message: 'Supplier transaction not found' });
    }

    res.status(200).json({
      success: true,
      message: 'Supplier transaction updated successfully',
      data: presentTransaction(transaction)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteSupplierTransaction = async (req, res) => {
  try {
    const { transactionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(transactionId)) {
      return res.status(400).json({ success: false, message: 'Valid transaction ID is required' });
    }

    const transaction = await SupplierTransaction.findOneAndDelete({
      _id: transactionId,
      vendorId: req.user._id
    });
    if (!transaction) {
      return res.status(404).json({ success: false, message: 'Supplier transaction not found' });
    }

    res.status(200).json({
      success: true,
      message: 'Supplier transaction deleted successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.addSupplierPayment = async (req, res) => {
  try {
    const { transactionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(transactionId)) {
      return res.status(400).json({ success: false, message: 'Valid transaction ID is required' });
    }

    const body = req.body || {};
    const amount = roundMoney(Number(body.amount));
    const paymentDate = parseDate(body.paymentDate);
    const paymentMethod = normalizeText(body.paymentMethod || 'cash');
    const notes = normalizeText(body.notes);

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Payment amount must be greater than zero' });
    }
    if (!paymentDate) {
      return res.status(400).json({ success: false, message: 'Payment date must be a valid calendar date' });
    }
    if (!paymentMethods.includes(paymentMethod)) {
      return res.status(400).json({ success: false, message: 'Select a valid payment method' });
    }
    if (notes.length > 500) {
      return res.status(400).json({ success: false, message: 'Notes must be 500 characters or fewer' });
    }

    const transaction = await SupplierTransaction.findOneAndUpdate(
      {
        _id: transactionId,
        vendorId: req.user._id,
        $expr: {
          $gte: [
            { $subtract: ['$totalAmount', '$amountPaid'] },
            amount
          ]
        }
      },
      {
        $inc: { amountPaid: amount },
        $push: {
          payments: { amount, paymentDate, paymentMethod, notes }
        }
      },
      { new: true, runValidators: true }
    );

    if (!transaction) {
      const exists = await SupplierTransaction.exists({
        _id: transactionId,
        vendorId: req.user._id
      });
      if (!exists) {
        return res.status(404).json({ success: false, message: 'Supplier transaction not found' });
      }
      return res.status(400).json({
        success: false,
        message: 'Payment cannot exceed the outstanding supplier balance'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Supplier payment recorded successfully',
      data: presentTransaction(transaction)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
