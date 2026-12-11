const express = require('express');
const router = express.Router();
const {
  getSupplierTransactions,
  createSupplier,
  renameSupplierTransactions,
  deleteSupplierTransactions,
  createSupplierPayment,
  createSupplierTransaction,
  updateSupplierTransaction,
  deleteSupplierTransaction,
  addSupplierPayment
} = require('../controllers/supplierTransactionController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.use(authorize('vendor'));

router.route('/')
  .get(getSupplierTransactions)
  .post(createSupplierTransaction);

router.route('/suppliers')
  .post(createSupplier)
  .put(renameSupplierTransactions)
  .delete(deleteSupplierTransactions);

router.post('/supplier-payments', createSupplierPayment);

router.route('/:transactionId')
  .put(updateSupplierTransaction)
  .delete(deleteSupplierTransaction);

router.post('/:transactionId/payments', addSupplierPayment);

module.exports = router;
