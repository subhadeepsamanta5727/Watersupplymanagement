const mongoose = require('mongoose');

const supplierPaymentSchema = new mongoose.Schema({
  amount: {
    type: Number,
    required: true,
    validate: {
      validator(value) {
        return this.type === 'adjustment' ? value !== 0 : value >= 0.01;
      },
      message: 'Payment amount must be positive, and adjustments must be non-zero'
    }
  },
  type: {
    type: String,
    enum: ['payment', 'adjustment'],
    default: 'payment'
  },
  paymentDate: {
    type: Date,
    required: true,
    default: Date.now
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'bank_transfer', 'upi', 'cheque', 'other'],
    default: 'cash'
  },
  notes: {
    type: String,
    trim: true,
    default: ''
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, { _id: true });

const supplierTransactionSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  supplierName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120
  },
  invoiceNumber: {
    type: String,
    trim: true,
    maxlength: 120,
    default: ''
  },
  transactionDate: {
    type: Date,
    required: true,
    default: Date.now
  },
  totalAmount: {
    type: Number,
    required: true,
    min: 0.01
  },
  amountPaid: {
    type: Number,
    required: true,
    min: 0,
    default: 0
  },
  notes: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ''
  },
  payments: {
    type: [supplierPaymentSchema],
    default: []
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

supplierTransactionSchema.index({ vendorId: 1, transactionDate: -1 });

module.exports = mongoose.model('SupplierTransaction', supplierTransactionSchema);
