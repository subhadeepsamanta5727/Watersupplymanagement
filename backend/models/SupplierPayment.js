const mongoose = require('mongoose');

const supplierPaymentSchema = new mongoose.Schema({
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
  amount: {
    type: Number,
    required: true,
    min: 0.01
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
  createdAt: {
    type: Date,
    default: Date.now
  }
});

supplierPaymentSchema.index({ vendorId: 1, supplierName: 1, paymentDate: -1 });

module.exports = mongoose.model('SupplierPayment', supplierPaymentSchema);
