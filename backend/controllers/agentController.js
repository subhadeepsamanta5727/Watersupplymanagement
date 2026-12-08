const mongoose = require('mongoose');
const User = require('../models/User');
const Order = require('../models/Order');
const Payment = require('../models/Payment');
const VendorCustomer = require('../models/VendorCustomer');
const AgentSettlement = require('../models/AgentSettlement');
const { parsePagination } = require('../utils/pagination');
const { getIndiaDayBounds } = require('../utils/indiaDate');

exports.getDashboard = async (req, res) => {
  try {
    const vendorId = req.user.vendorId;
    const agentId = req.user._id;
    if (!vendorId) {
      return res.status(403).json({ success: false, message: 'Delivery agent has no vendor account' });
    }

    const vendor = await User.findById(vendorId).select('name upiId').lean();
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'The vendor assigned to this agent could not be found.' });
    }

    const now = new Date();
    const query = {
      vendorId,
      status: 'pending',
      $and: [
        {
          $or: [
            { scheduledDeliveryDate: null },
            { scheduledDeliveryDate: { $exists: false } },
            { scheduledDeliveryDate: { $lte: now } }
          ]
        }
      ]
    };
    const scope = req.query.scope;
    if (scope === 'mine') {
      query.deliveryAgentId = agentId;
    } else if (scope === 'unassigned') {
      query.$and.push({ $or: [{ deliveryAgentId: null }, { deliveryAgentId: { $exists: false } }] });
    } else if (scope === 'available') {
      query.$and.push({ $or: [{ deliveryAgentId: null }, { deliveryAgentId: agentId }, { deliveryAgentId: { $exists: false } }] });
    }
    const pagination = parsePagination(req.query);
    let orderQuery = Order.find(query)
      .populate('customerId', 'name phone address')
      .populate('deliveryAgentId', 'name')
      .sort({ createdAt: 1, _id: 1 });
    let pageInfo;

    if (pagination) {
      const total = await Order.countDocuments(query);
      orderQuery = orderQuery
        .skip((pagination.page - 1) * pagination.limit)
        .limit(pagination.limit);
      pageInfo = {
        ...pagination,
        total,
        totalPages: Math.ceil(total / pagination.limit)
      };
    }

    const orders = await orderQuery;
    const customerIds = [...new Set(orders.map((order) => order.customerId?._id?.toString()).filter(Boolean))];
    const relationships = await VendorCustomer.find({
      vendorId,
      customerId: { $in: customerIds }
    }).select('customerId bottlesOutstanding balance').lean();
    const statsByCustomer = new Map(
      relationships.map((relationship) => [
        relationship.customerId.toString(),
        {
          bottlesOutstanding: relationship.bottlesOutstanding || 0,
          balance: Number(relationship.balance || 0)
        }
      ])
    );

    const data = orders.map((order) => {
      const row = order.toObject();
      if (row.customerId) {
        const custStats = statsByCustomer.get(row.customerId._id.toString());
        const balance = Number(custStats?.balance || 0);
        row.customerId.bottlesOutstanding = custStats?.bottlesOutstanding || 0;
        row.customerId.balance = balance;
        row.customerId.advanceAmount = balance < 0 ? Math.abs(balance) : 0;
      }
      return row;
    });

    const { start, end } = getIndiaDayBounds();
    const [paymentTotals, completedToday, todayDeliveredOrders, todayPayments, jarsCollectedToday, assignedToMe, latestSettlements] = await Promise.all([
      Payment.aggregate([
        { $match: {
          vendorId,
          collectedByAgentId: agentId,
          paymentMethod: { $in: ['cash', 'online'] },
          status: 'captured'
        } },
        {
          $group: {
            _id: null,
            todayCash: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$paymentMethod', 'cash'] },
                      { $gte: ['$paymentDate', start] },
                      { $lt: ['$paymentDate', end] }
                    ]
                  },
                  '$amount',
                  0
                ]
              }
            },
            todayOnline: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$paymentMethod', 'online'] },
                      { $gte: ['$paymentDate', start] },
                      { $lt: ['$paymentDate', end] }
                    ]
                  },
                  '$amount',
                  0
                ]
              }
            },
            pendingCash: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$paymentMethod', 'cash'] },
                      { $eq: [{ $ifNull: ['$agentSettlementId', null] }, null] }
                    ]
                  },
                  '$amount',
                  0
                ]
              }
            }
          }
        }
      ]),
      Order.countDocuments({
        vendorId,
        deliveryAgentId: agentId,
        status: 'delivered',
        deliveryDate: { $gte: start, $lt: end }
      }),
      Order.find({
        vendorId,
        deliveryAgentId: agentId,
        status: 'delivered',
        deliveryDate: { $gte: start, $lt: end }
      })
        .populate('customerId', 'name phone')
        .select('customerId products totalAmount bottlesDelivered bottlesReturned deliveryPaymentStatus deliveryDate')
        .sort({ deliveryDate: -1 })
        .lean(),
      Payment.find({
        vendorId,
        collectedByAgentId: agentId,
        paymentMethod: { $in: ['cash', 'online'] },
        status: 'captured',
        paymentDate: { $gte: start, $lt: end }
      })
        .select('orderId paymentMethod amount')
        .lean(),
      Order.aggregate([
        {
          $match: {
            vendorId,
            deliveryAgentId: agentId,
            status: 'delivered',
            deliveryDate: { $gte: start, $lt: end }
          }
        },
        {
          $group: {
            _id: null,
            total: { $sum: { $ifNull: ['$bottlesReturned', 0] } }
          }
        }
      ]),
      Order.countDocuments({ vendorId, deliveryAgentId: agentId, status: 'pending' }),
      AgentSettlement.find({ vendorId, agentId })
        .sort({ submittedAt: -1 })
        .limit(5)
        .select('amount submittedAt')
        .lean()
    ]);

    const paymentsByOrder = new Map();
    for (const payment of todayPayments) {
      if (!payment.orderId) continue;
      const orderId = payment.orderId.toString();
      if (!paymentsByOrder.has(orderId)) {
        paymentsByOrder.set(orderId, { cashCollected: 0, onlineCollected: 0, methods: new Set() });
      }
      const orderPayments = paymentsByOrder.get(orderId);
      if (payment.paymentMethod === 'cash') orderPayments.cashCollected += Number(payment.amount || 0);
      if (payment.paymentMethod === 'online') orderPayments.onlineCollected += Number(payment.amount || 0);
      orderPayments.methods.add(payment.paymentMethod);
    }

    const todayDelivered = todayDeliveredOrders.map((order) => {
      const orderPayments = paymentsByOrder.get(order._id.toString());
      const paymentMode = order.deliveryPaymentStatus === 'adjust_from_advance'
        ? 'ADJUST FROM ADVANCE'
        : orderPayments
          ? Array.from(orderPayments.methods).map((method) => method.toUpperCase()).join(' / ')
          : 'DUE';
      return {
        ...order,
        paymentMode,
        cashCollected: orderPayments?.cashCollected || 0,
        onlineCollected: orderPayments?.onlineCollected || 0
      };
    });

    res.status(200).json({
      success: true,
      ...(pageInfo ? { pagination: pageInfo } : {}),
      data: {
        vendor: { name: vendor.name, upiId: vendor.upiId || '' },
        orders: data,
        stats: {
          openDeliveries: pageInfo ? pageInfo.total : orders.length,
          assignedToMe,
          completedToday,
          jarsCollectedToday: jarsCollectedToday[0]?.total || 0,
          todayCash: paymentTotals[0]?.todayCash || 0,
          todayOnline: paymentTotals[0]?.todayOnline || 0,
          pendingCash: paymentTotals[0]?.pendingCash || 0
        },
        todayDelivered,
        settlements: latestSettlements
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.claimOrder = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.orderId)) {
      return res.status(400).json({ success: false, message: 'Invalid order ID' });
    }

    const order = await Order.findOneAndUpdate(
      {
        _id: req.params.orderId,
        vendorId: req.user.vendorId,
        status: 'pending',
        $or: [{ deliveryAgentId: null }, { deliveryAgentId: { $exists: false } }]
      },
      { $set: { deliveryAgentId: req.user._id } },
      { new: true }
    ).populate('deliveryAgentId', 'name');

    if (order) {
      return res.status(200).json({ success: true, data: order });
    }

    const existingOrder = await Order.findOne({
      _id: req.params.orderId,
      vendorId: req.user.vendorId
    }).select('status deliveryAgentId').populate('deliveryAgentId', 'name');
    if (!existingOrder) {
      return res.status(404).json({ success: false, message: 'Delivery not found' });
    }

    res.status(409).json({
      success: false,
      message: existingOrder.status !== 'pending'
        ? 'This delivery is no longer open'
        : `This delivery was already claimed${existingOrder.deliveryAgentId?.name ? ` by ${existingOrder.deliveryAgentId.name}` : ''}`
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.releaseOrder = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.orderId)) {
      return res.status(400).json({ success: false, message: 'Invalid order ID' });
    }

    const order = await Order.findOneAndUpdate(
      {
        _id: req.params.orderId,
        vendorId: req.user.vendorId,
        status: 'pending',
        deliveryAgentId: req.user._id
      },
      { $set: { deliveryAgentId: null } },
      { new: true }
    );
    if (!order) {
      return res.status(409).json({ success: false, message: 'This delivery is not currently claimed by you' });
    }

    res.status(200).json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
