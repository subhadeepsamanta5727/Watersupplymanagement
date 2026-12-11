const mongoose = require('mongoose');

const supplierSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120
  },
  nameKey: {
    type: String,
    required: true,
    trim: true,
    lowercase: true
  },
  phone: {
    type: String,
    trim: true,
    default: '',
    maxlength: 30
  },
  address: {
    type: String,
    trim: true,
    default: '',
    maxlength: 300
  }
}, { timestamps: true });

supplierSchema.index({ vendorId: 1, nameKey: 1 }, { unique: true });

module.exports = mongoose.model('Supplier', supplierSchema);
