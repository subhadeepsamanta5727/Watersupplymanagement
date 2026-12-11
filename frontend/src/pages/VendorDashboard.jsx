import React, { useState, useEffect } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useAuth, API_URL } from '../context/AuthContext';
import { loadRazorpayScript } from '../utils/loadRazorpayScript';
import VendorAgentsPanel from '../components/VendorAgentsPanel';
import ThemeToggle from '../components/ThemeToggle';
import {
  Building, Package, Users, Truck, DollarSign, LogOut, Plus, FileText,
  AlertTriangle, RefreshCw, CheckCircle, Info, Calendar, Download, Menu, X, Settings,
  IndianRupee, Edit, Activity, MapPin, Eye, EyeOff, Clock, ArrowLeft, History,
  Boxes, ShoppingBag, Layers, TrendingUp, TrendingDown, Tag, Percent,
  ChevronRight, Lock, UserCheck, Sparkles, Trash2, CreditCard
} from 'lucide-react';

const getStockStatus = (stock) => {
  const quantity = Number(stock || 0);
  if (quantity <= 0) return { label: 'Out of Stock', className: 'bg-rose-500/10 text-rose-400' };
  if (quantity < 5) return { label: 'Low Stock', className: 'bg-amber-500/10 text-amber-300' };
  return { label: 'In Stock', className: 'bg-emerald-500/10 text-emerald-400' };
};

const getTotalOutstandingBalance = (customerList) => customerList.reduce((total, customer) => {
  const balance = Number(customer.balance);
  return total + (Number.isFinite(balance) ? Math.max(balance, 0) : 0);
}, 0);

const getDateInputValue = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getIndiaDateKey = (date) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(date);

const getIndiaCurrentYear = () => Number(new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric'
}).format(new Date()));

const getSupplierTransactionId = (transaction) => String(
  transaction?._id ?? transaction?.id ?? transaction?.transactionId ?? ''
).trim();

const isValidSupplierTransactionId = (id) => /^[a-f\d]{24}$/i.test(id);

const EXPENSE_TYPES = [
  'Fuel',
  'Salary',
  'Rent',
  'Utilities',
  'Vehicle Maintenance',
  'Packaging',
  'Transport',
  'Repairs',
  'Marketing',
  'Other'
];

const VendorDashboard = () => {
  const { logout, user, authFetch, refreshUser } = useAuth();
  const currentIndiaYear = getIndiaCurrentYear();
  const [activeTab, setActiveTab] = useState('overview'); // overview, subscription, products, inventory, purchases, suppliers, customers, agents, deliveries, payments, settings
  const [sidebarOpen, setSidebarOpen] = useState(false);
  
  // Data states
  const [subStatus, setSubStatus] = useState(null);
  const [availablePlans, setAvailablePlans] = useState([]);
  const [products, setProducts] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [supplierTransactions, setSupplierTransactions] = useState([]);
  const [supplierPayments, setSupplierPayments] = useState([]);
  const [supplierProfiles, setSupplierProfiles] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [agents, setAgents] = useState([]);
  const [orders, setOrders] = useState([]);
  const [payments, setPayments] = useState([]);
  const [deliveryLogFilter, setDeliveryLogFilter] = useState('all');
  const [deliveryLogPage, setDeliveryLogPage] = useState(1);
  const [analyticsTimeframe, setAnalyticsTimeframe] = useState('today'); // today, yesterday, month
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const [hoveredBar, setHoveredBar] = useState(null);

  // Form modals
  const [showProductModal, setShowProductModal] = useState(false);
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [purchasePage, setPurchasePage] = useState(1);
  const [selectedPurchaseBill, setSelectedPurchaseBill] = useState(null);
  const [selectedSupplierName, setSelectedSupplierName] = useState('');
  const [showSupplierManagerModal, setShowSupplierManagerModal] = useState(false);
  const [showSupplierNameModal, setShowSupplierNameModal] = useState(false);
  const [supplierNameInput, setSupplierNameInput] = useState('');
  const [supplierPhoneInput, setSupplierPhoneInput] = useState('');
  const [supplierAddressInput, setSupplierAddressInput] = useState('');
  const [supplierNameEditTarget, setSupplierNameEditTarget] = useState('');
  const [showSupplierBalancePaymentModal, setShowSupplierBalancePaymentModal] = useState(false);
  const [supplierBalancePaymentSupplierName, setSupplierBalancePaymentSupplierName] = useState('');
  const [showSupplierTransactionModal, setShowSupplierTransactionModal] = useState(false);
  const [supplierTransactionEditTarget, setSupplierTransactionEditTarget] = useState(null);
  const [selectedSupplierTransaction, setSelectedSupplierTransaction] = useState(null);
  const [expandedSupplierTransactionId, setExpandedSupplierTransactionId] = useState('');
  const [supplierLedgerPage, setSupplierLedgerPage] = useState(1);
  const [supplierPaymentLedgerPage, setSupplierPaymentLedgerPage] = useState(1);
  const [showPurchaseReportModal, setShowPurchaseReportModal] = useState(false);
  const [reportDate, setReportDate] = useState(() => getDateInputValue());
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showBalanceModal, setShowBalanceModal] = useState(false);
  const [selectedCustomerForBalance, setSelectedCustomerForBalance] = useState(null);
  const [customerBalanceInput, setCustomerBalanceInput] = useState('');

  // Form states - Product
  const [prodName, setProdName] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodPurchasePrice, setProdPurchasePrice] = useState('');
  const [prodIsReturnable, setProdIsReturnable] = useState(true);
  const [prodSecurityDeposit, setProdSecurityDeposit] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodQty, setProdQty] = useState('');
  const [prodStock, setProdStock] = useState('');
  const [editingProduct, setEditingProduct] = useState(null);
  const [isStockUpdateOnly, setIsStockUpdateOnly] = useState(false);

  // Form states - Customer Custom Pricing
  const [showCustomPriceModal, setShowCustomPriceModal] = useState(false);
  const [selectedCustomerForPricing, setSelectedCustomerForPricing] = useState(null);
  const [customerCustomPrices, setCustomerCustomPrices] = useState({});

  // Form states - Product Custom Pricing
  const [showProductCustomPriceModal, setShowProductCustomPriceModal] = useState(false);
  const [selectedProdForCustomPricing, setSelectedProdForCustomPricing] = useState(null);
  const [selectedCustForProdPricing, setSelectedCustForProdPricing] = useState('');
  const [custProdPriceInput, setCustProdPriceInput] = useState('');
  const [prodCustomPriceLoading, setProdCustomPriceLoading] = useState(false);
  const [prodCustomPriceError, setProdCustomPriceError] = useState('');
  const [prodCustomPriceSuccess, setProdCustomPriceSuccess] = useState('');

  // Form states - Damaged Jar & Security Deposit Refund
  const [showDamageJarModal, setShowDamageJarModal] = useState(false);
  const [showRefundDepositModal, setShowRefundDepositModal] = useState(false);
  const [selectedCustForDamage, setSelectedCustForDamage] = useState(null);
  const [damageJarCount, setDamageJarCount] = useState(1);
  const [damagePenaltyAmount, setDamagePenaltyAmount] = useState('');
  const [damageDeductDeposit, setDamageDeductDeposit] = useState(false);
  const [damageNotes, setDamageNotes] = useState('');
  const [refundDepositAmount, setRefundDepositAmount] = useState('');
  const [refundAdjustBalance, setRefundAdjustBalance] = useState(false);
  const [refundNotes, setRefundNotes] = useState('');

  // Analytics states - Profit & Loss
  const [customerFilter, setCustomerFilter] = useState('all');
  const [profitLossData, setProfitLossData] = useState(null);
  const [profitLossTimeframe, setProfitLossTimeframe] = useState('month');
  const [profitLossYear, setProfitLossYear] = useState(getIndiaCurrentYear());
  const [profitLossLoading, setProfitLossLoading] = useState(false);
  const [profitLossError, setProfitLossError] = useState('');
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expenseType, setExpenseType] = useState('Fuel');
  const [expenseName, setExpenseName] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(getDateInputValue());
  const [expenseError, setExpenseError] = useState('');
  const [expenseSaving, setExpenseSaving] = useState(false);

  // Form states - Purchase / Stock Inward
  const [purchaseProdId, setPurchaseProdId] = useState('');
  const [purchaseQty, setPurchaseQty] = useState('');
  const [purchaseSupplier, setPurchaseSupplier] = useState('');
  const [purchaseUnitCost, setPurchaseUnitCost] = useState('');
  const [purchaseTotalAmount, setPurchaseTotalAmount] = useState('');
  const [purchaseAmountPaid, setPurchaseAmountPaid] = useState('');
  const [purchaseInvoice, setPurchaseInvoice] = useState('');
  const [purchaseNotes, setPurchaseNotes] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [supplierTransactionName, setSupplierTransactionName] = useState('');
  const [supplierTransactionInvoice, setSupplierTransactionInvoice] = useState('');
  const [supplierTransactionDate, setSupplierTransactionDate] = useState(getDateInputValue());
  const [supplierTransactionTotal, setSupplierTransactionTotal] = useState('');
  const [supplierTransactionInitialPaid, setSupplierTransactionInitialPaid] = useState('');
  const [supplierTransactionPaymentMethod, setSupplierTransactionPaymentMethod] = useState('cash');
  const [supplierTransactionNotes, setSupplierTransactionNotes] = useState('');
  const [supplierPaymentAmount, setSupplierPaymentAmount] = useState('');
  const [supplierPaymentDate, setSupplierPaymentDate] = useState(getDateInputValue());
  const [supplierPaymentMethod, setSupplierPaymentMethod] = useState('cash');
  const [supplierPaymentNotes, setSupplierPaymentNotes] = useState('');

  // Form states - Customer
  const [custPhone, setCustPhone] = useState('');
  const [custName, setCustName] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [showNewCustFields, setShowNewCustFields] = useState(false);

  // Form states - Order (Delivery)
  const [selectedCustId, setSelectedCustId] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [orderQty, setOrderQty] = useState(1);
  const [bottlesDelivered, setBottlesDelivered] = useState(1);
  const [bottlesReturned, setBottlesReturned] = useState(0);

  // Form states - Payment
  const [payCustId, setPayCustId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payNotes, setPayNotes] = useState('');

  // Settings Form States
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profileAddress, setProfileAddress] = useState('');
  const [profilePassword, setProfilePassword] = useState('');
  const [showProfilePassword, setShowProfilePassword] = useState(false);
  const [upiId, setUpiId] = useState('');
  const [profileSlots, setProfileSlots] = useState([]);
  const [newSlotText, setNewSlotText] = useState('');

  // Form states - View Records
  const [selectedCustForRecords, setSelectedCustForRecords] = useState(null);
  const [recordsSubTab, setRecordsSubTab] = useState('orders');
  const [recordsOrderPage, setRecordsOrderPage] = useState(1);
  const [recordsPaymentPage, setRecordsPaymentPage] = useState(1);
  const [recordsPerPage, setRecordsPerPage] = useState(5);

  // Form states - Process Request
  const [showProcessReqModal, setShowProcessReqModal] = useState(false);
  const [processingOrder, setProcessingOrder] = useState(null);
  const [reqBottlesDelivered, setReqBottlesDelivered] = useState('');
  const [reqBottlesReturned, setReqBottlesReturned] = useState('');
  const [reqTotalQty, setReqTotalQty] = useState(0);
  const [reqPaymentMethod, setReqPaymentMethod] = useState('due'); // due or cash
  const [reqPaymentAmount, setReqPaymentAmount] = useState('');
  const [reqError, setReqError] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchAllPages = async (endpoint) => {
    const limit = 100;
    const firstPage = await authFetch(`${endpoint}?page=1&limit=${limit}`);
    if (!firstPage.success) return firstPage;

    const totalPages = Math.max(1, firstPage.pagination?.totalPages || 1);
    if (totalPages === 1) return firstPage;

    const remainingPages = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, index) =>
        authFetch(`${endpoint}?page=${index + 2}&limit=${limit}`))
    );
    if (remainingPages.some((result) => !result.success)) {
      throw new Error(`Failed to load all pages for ${endpoint}`);
    }

    return {
      ...firstPage,
      count: firstPage.pagination.total,
      data: [firstPage, ...remainingPages].flatMap((page) => page.data)
    };
  };

  // Fetch all vendor data
  const fetchData = async () => {
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        authFetch('/vendor/subscription'),
        authFetch('/vendor/products'),
        fetchAllPages('/vendor/customers'),
        fetchAllPages('/orders'),
        fetchAllPages('/orders/payments'),
        authFetch('/vendor/plans'),
        authFetch('/vendor/agents'),
        authFetch('/purchases'),
        authFetch('/vendor/supplier-transactions')
      ]);
      const [subRes, prodRes, custRes, orderRes, payRes, plansRes, agentsRes, purchasesRes, supplierTransactionsRes] = results.map((result) => {
        if (result.status === 'rejected') {
          console.error('Failed to load dashboard data:', result.reason);
          return null;
        }
        return result.value;
      });

      if (subRes?.success) {
        setSubStatus(subRes.status);
      }

      if (prodRes?.success) setProducts(prodRes.data);
      if (purchasesRes?.success) setPurchases(purchasesRes.data || []);
      if (supplierTransactionsRes?.success) {
        setSupplierTransactions(supplierTransactionsRes.data || []);
        setSupplierPayments(supplierTransactionsRes.supplierPayments || []);
        setSupplierProfiles(supplierTransactionsRes.suppliers || []);
      }
      if (custRes?.success) setCustomers(custRes.data);
      if (orderRes?.success) setOrders(orderRes.data);
      if (payRes?.success) setPayments(payRes.data);
      if (plansRes?.success) setAvailablePlans(plansRes.data);
      if (agentsRes?.success) {
        setAgents(agentsRes.data);
      } else {
        setError(agentsRes?.message || 'Failed to load delivery agents');
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchProfitLoss = async (tf = profitLossTimeframe, year = profitLossYear) => {
    setProfitLossLoading(true);
    setProfitLossError('');
    try {
      const params = new URLSearchParams({ timeframe: tf });
      if (tf === 'chosenYear') params.set('year', String(year));
      const res = await authFetch(`/vendor/profit-loss?${params.toString()}`);
      if (res?.success) {
        setProfitLossData(res.data);
      } else {
        setProfitLossError(res?.message || 'Failed to load profit and loss data.');
      }
    } catch (err) {
      console.error('Failed to load profit loss data:', err);
      setProfitLossError('Connection failure while loading profit and loss data.');
    } finally {
      setProfitLossLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'profitLoss') {
      fetchProfitLoss(profitLossTimeframe);
    }
  }, [activeTab, profitLossTimeframe, profitLossYear]);

  const handleDownloadProfitLossPdf = () => {
    if (!profitLossData) return;

    const timeframeLabels = {
      today: 'Today',
      week: 'Last 1 Week',
      month: 'Last 1 Month',
      year: 'Last 1 Year',
      chosenYear: `Year ${profitLossYear}`
    };
    const periodLabel = timeframeLabels[profitLossTimeframe] || profitLossTimeframe;
    const summary = profitLossData.summary || {};
    const formatRs = (val) => `Rs. ${Number(val || 0).toLocaleString('en-IN')}`;

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    doc.text('Profit & Loss Report', 14, 18);

    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(`Vendor: ${user?.name || 'Vendor'}`, 14, 25);
    doc.text(`Period: ${periodLabel}`, 14, 30);
    doc.text(`Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`, 14, 35);

    autoTable(doc, {
      startY: 42,
      head: [['Summary Metric', 'Value']],
      body: [
        ['Total Sales Revenue', formatRs(summary.totalRevenue)],
        ['Delivered Orders / Units Sold', `${summary.totalDeliveredOrders || 0} orders (${summary.totalUnitsSold || 0} units)`],
        ['Cost of Goods Sold (COGS)', formatRs(summary.totalCOGS)],
        ['Gross Profit (Sales - COGS)', formatRs(summary.totalGrossProfit)],
        ['Operating Expenses', formatRs(summary.totalExpenses)],
        ['Net Profit (Gross Profit - Expenses)', formatRs(summary.totalNetProfit)]
      ],
      theme: 'grid',
      headStyles: { fillColor: [14, 116, 144] },
      styles: { fontSize: 9.5 }
    });

    const expenses = profitLossData.expenses || [];
    autoTable(doc, {
      startY: (doc.lastAutoTable?.finalY || 95) + 8,
      head: [['Date', 'Expense Type', 'Name / Details', 'Amount']],
      body: expenses.length > 0
        ? expenses.map((exp) => [
            new Date(exp.expenseDate).toLocaleDateString('en-IN', {
              timeZone: 'Asia/Kolkata',
              day: 'numeric',
              month: 'short',
              year: 'numeric'
            }),
            exp.expenseType || '-',
            exp.name || '-',
            formatRs(exp.amount)
          ])
        : [['No operating expenses recorded in this period.', '', '', '']],
      theme: 'striped',
      headStyles: { fillColor: [190, 18, 60] },
      styles: { fontSize: 8.5 }
    });

    const productsList = profitLossData.productBreakdown || [];
    autoTable(doc, {
      startY: (doc.lastAutoTable?.finalY || 130) + 8,
      head: [['Product', 'Units Sold', 'Revenue', 'COGS', 'Gross Profit', 'Margin %']],
      body: productsList.length > 0
        ? productsList.map((prod) => [
            prod.name || '-',
            `${prod.unitsSold || 0}`,
            formatRs(prod.revenue),
            formatRs(prod.cogs),
            formatRs(prod.profit),
            `${prod.margin || 0}%`
          ])
        : [['No product deliveries in this period.', '', '', '', '', '']],
      theme: 'striped',
      headStyles: { fillColor: [15, 118, 110] },
      styles: { fontSize: 8.5 }
    });

    const customersList = profitLossData.customerBreakdown || [];
    autoTable(doc, {
      startY: (doc.lastAutoTable?.finalY || 170) + 8,
      head: [['Customer', 'Orders', 'Units', 'Revenue', 'COGS', 'Gross Profit', 'Margin %']],
      body: customersList.length > 0
        ? customersList.map((cust) => [
            cust.phone ? `${cust.name} (${cust.phone})` : (cust.name || '-'),
            `${cust.ordersCount || 0}`,
            `${cust.unitsSold || 0}`,
            formatRs(cust.revenue),
            formatRs(cust.cogs),
            formatRs(cust.profit),
            `${cust.margin || 0}%`
          ])
        : [['No customer deliveries recorded in this period.', '', '', '', '', '', '']],
      theme: 'striped',
      headStyles: { fillColor: [30, 64, 175] },
      styles: { fontSize: 8.5 }
    });

    const fileSuffix = profitLossTimeframe === 'chosenYear' ? `year-${profitLossYear}` : profitLossTimeframe;
    doc.save(`profit-loss-report-${fileSuffix}-${getDateInputValue()}.pdf`);
  };

  const handleDownloadCustomersExcel = () => {
    if (!customers || customers.length === 0) return;
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Customer Name', 'Phone Number', 'Address'].join(','),
      ...customers.map((cust) => [
        escapeCsv(cust.name || ''),
        escapeCsv(cust.phone || ''),
        escapeCsv(cust.address || '')
      ].join(','))
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `customers-list_${getDateInputValue()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenExpenseModal = () => {
    setExpenseType('Fuel');
    setExpenseName('');
    setExpenseAmount('');
    setExpenseDate(getDateInputValue());
    setExpenseError('');
    setShowExpenseModal(true);
  };

  const handleRecordExpense = async (event) => {
    event.preventDefault();
    setExpenseError('');
    const amount = Number(expenseAmount);
    if (!expenseType || !expenseName.trim() || !Number.isFinite(amount) || amount <= 0 || !expenseDate) {
      setExpenseError('Enter an expense type, name, valid amount, and date.');
      return;
    }

    setExpenseSaving(true);
    try {
      const result = await authFetch('/vendor/expenses', {
        method: 'POST',
        body: JSON.stringify({
          expenseType,
          name: expenseName.trim(),
          amount,
          expenseDate
        })
      });
      if (!result?.success) {
        setExpenseError(result?.message || 'Could not record this expense.');
        return;
      }

      setShowExpenseModal(false);
      await fetchProfitLoss(profitLossTimeframe, profitLossYear);
    } catch (err) {
      console.error('Failed to record expense:', err);
      setExpenseError('Connection failure while recording the expense.');
    } finally {
      setExpenseSaving(false);
    }
  };

  useEffect(() => {
    if (user) {
      setProfileName(user.name || '');
      setProfilePhone(user.phone || '');
      setProfileEmail(user.email || '');
      setProfileAddress(user.address || '');
      setUpiId(user.upiId || '');
      setProfileSlots(user.deliverySlots || []);
    }
  }, [user]);

  // Handle settings update
  const handleUpdateSettings = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const payload = {
        name: profileName,
        phone: profilePhone,
        email: profileEmail,
        address: profileAddress,
        upiId,
        deliverySlots: profileSlots
      };

      if (profilePassword) {
        payload.password = profilePassword;
      }

      const res = await authFetch('/vendor/profile', {
        method: 'PUT',
        body: JSON.stringify(payload)
      });

      if (res.success) {
        setSuccess('Profile settings updated successfully!');
        setProfilePassword('');
        await refreshUser();
      } else {
        setError(res.message || 'Failed to update settings');
      }
    } catch (err) {
      setError('Connection failure');
    } finally {
      setLoading(false);
    }
  };

  // Handle save product (add or update)
  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (isStockUpdateOnly) {
      const stockAddition = Number(prodStock);
      if (!Number.isInteger(stockAddition) || stockAddition < 1) {
        return setError('Enter a whole number of units to add.');
      }
    } else if (!prodName || !prodPrice) {
      return setError('Name and Price are required');
    }

    try {
      const payload = {
        name: prodName,
        price: Number(prodPrice),
        purchasePrice: prodPurchasePrice !== '' ? Number(prodPurchasePrice) : 0,
        isReturnable: Boolean(prodIsReturnable),
        securityDeposit: prodIsReturnable && prodSecurityDeposit !== '' ? Number(prodSecurityDeposit) : 0,
        description: prodDesc,
        quantity: prodQty
      };

      let res;
      if (editingProduct && isStockUpdateOnly) {
        res = await authFetch(`/vendor/products/${editingProduct._id}`, {
          method: 'PUT',
          body: JSON.stringify({ stockAddition: Number(prodStock) })
        });
      } else if (editingProduct) {
        res = await authFetch(`/vendor/products/${editingProduct._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
      } else {
        res = await authFetch('/vendor/products', {
          method: 'POST',
          body: JSON.stringify({ ...payload, stock: 0 })
        });
      }

      if (res.success) {
        setSuccess(isStockUpdateOnly ? 'Stock successfully added!' : (editingProduct ? 'Product successfully updated!' : 'Product successfully added!'));
        setProdName('');
        setProdPrice('');
        setProdPurchasePrice('');
        setProdIsReturnable(true);
        setProdSecurityDeposit('');
        setProdDesc('');
        setProdQty('');
        setProdStock('');
        setEditingProduct(null);
        setShowProductModal(false);
        fetchData();
      } else {
        setError(res.message || 'Failed to save product');
      }
    } catch (err) {
      setError('Connection failure');
    }
  };

  const handleDeleteProduct = async (productId) => {
    if (!window.confirm('Are you sure you want to delete this product?')) return;
    setError('');
    try {
      const res = await authFetch(`/vendor/products/${productId}`, {
        method: 'DELETE'
      });
      if (res.success) {
        setSuccess('Product successfully deleted!');
        fetchData();
      } else {
        setError(res.message || 'Failed to delete product');
      }
    } catch (err) {
      setError('Connection failure');
    }
  };

  // Custom customer pricing handlers
  const handleOpenCustomPriceModal = (customer) => {
    setError('');
    setSuccess('');
    setSelectedCustomerForPricing(customer);
    const initialMap = {};
    (customer.customPrices || []).forEach((cp) => {
      const pid = cp.productId?._id ? cp.productId._id.toString() : (cp.productId ? cp.productId.toString() : '');
      if (pid) {
        initialMap[pid] = cp.price;
      }
    });
    setCustomerCustomPrices(initialMap);
    setShowCustomPriceModal(true);
  };

  const handleSaveCustomPrices = async (e) => {
    e.preventDefault();
    if (!selectedCustomerForPricing) return;
    setError('');
    setSuccess('');

    try {
      const customPricesArray = Object.entries(customerCustomPrices)
        .filter(([_, price]) => price !== '' && !isNaN(Number(price)) && Number(price) >= 0)
        .map(([productId, price]) => ({
          productId,
          price: Number(price)
        }));

      const res = await authFetch(`/vendor/customers/${selectedCustomerForPricing.customerId}/custom-prices`, {
        method: 'PUT',
        body: JSON.stringify({ customPrices: customPricesArray })
      });

      if (res.success) {
        setSuccess(`Custom pricing updated for ${selectedCustomerForPricing.name}`);
        setShowCustomPriceModal(false);
        setSelectedCustomerForPricing(null);
        fetchData();
      } else {
        setError(res.message || 'Failed to update custom prices');
      }
    } catch (err) {
      setError('Connection failure while saving custom prices');
    }
  };

  // Product-specific custom pricing handlers
  const handleOpenProductCustomPriceModal = (prod) => {
    setProdCustomPriceError('');
    setProdCustomPriceSuccess('');
    setSelectedProdForCustomPricing(prod);
    setSelectedCustForProdPricing('');
    setCustProdPriceInput('');
    setShowProductCustomPriceModal(true);
  };

  const handleSelectCustomerForProdPricing = (customerId) => {
    setSelectedCustForProdPricing(customerId);
    setProdCustomPriceError('');
    setProdCustomPriceSuccess('');
    if (!customerId || !selectedProdForCustomPricing) {
      setCustProdPriceInput('');
      return;
    }
    const cust = customers.find((c) => (c.customerId || c._id) === customerId);
    const pidStr = selectedProdForCustomPricing._id.toString();
    const existing = (cust?.customPrices || []).find(
      (cp) => (cp.productId?._id ? cp.productId._id.toString() : (cp.productId ? cp.productId.toString() : '')) === pidStr
    );
    if (existing && existing.price !== undefined && existing.price !== null) {
      setCustProdPriceInput(existing.price);
    } else {
      setCustProdPriceInput('');
    }
  };

  const handleSaveProductCustomPrice = async (e) => {
    e.preventDefault();
    setProdCustomPriceError('');
    setProdCustomPriceSuccess('');

    if (!selectedProdForCustomPricing || !selectedCustForProdPricing) {
      setProdCustomPriceError('Please select a customer.');
      return;
    }

    const priceNum = Number(custProdPriceInput);
    if (custProdPriceInput === '' || isNaN(priceNum) || priceNum < 0) {
      setProdCustomPriceError('Please enter a valid non-negative selling price.');
      return;
    }

    setProdCustomPriceLoading(true);
    try {
      const res = await authFetch(`/vendor/products/${selectedProdForCustomPricing._id}/custom-price`, {
        method: 'POST',
        body: JSON.stringify({
          customerId: selectedCustForProdPricing,
          price: priceNum
        })
      });

      if (res.success) {
        setProdCustomPriceSuccess(res.message || 'Custom price saved successfully!');
        setSelectedCustForProdPricing('');
        setCustProdPriceInput('');
        await fetchData();
      } else {
        setProdCustomPriceError(res.message || 'Failed to set custom price');
      }
    } catch (err) {
      setProdCustomPriceError('Connection error while saving custom price');
    } finally {
      setProdCustomPriceLoading(false);
    }
  };

  const handleRemoveProductCustomPrice = async (customerId) => {
    if (!selectedProdForCustomPricing) return;
    setProdCustomPriceError('');
    setProdCustomPriceSuccess('');
    setProdCustomPriceLoading(true);

    try {
      const res = await authFetch(`/vendor/products/${selectedProdForCustomPricing._id}/custom-price/${customerId}`, {
        method: 'DELETE'
      });

      if (res.success) {
        setProdCustomPriceSuccess('Custom price removed. Customer will see standard catalog price.');
        if (selectedCustForProdPricing === customerId) {
          setSelectedCustForProdPricing('');
          setCustProdPriceInput('');
        }
        await fetchData();
      } else {
        setProdCustomPriceError(res.message || 'Failed to remove custom price');
      }
    } catch (err) {
      setProdCustomPriceError('Connection error while removing custom price');
    } finally {
      setProdCustomPriceLoading(false);
    }
  };

  // Damaged Jar & Penalty Handlers
  const handleOpenDamageModal = (customer) => {
    setError('');
    setSuccess('');
    setSelectedCustForDamage(customer);
    setDamageJarCount(1);
    setDamagePenaltyAmount('');
    setDamageDeductDeposit(false);
    setDamageNotes('');
    setShowDamageJarModal(true);
  };

  const handleSubmitDamage = async (e) => {
    e.preventDefault();
    if (!selectedCustForDamage) return;
    setError('');
    setSuccess('');

    const count = Number(damageJarCount);
    if (!Number.isInteger(count) || count <= 0) {
      return setError('Please enter a valid whole number of damaged jars.');
    }
    if (count > selectedCustForDamage.bottlesOutstanding) {
      return setError(`Cannot exceed customer's pending jars (${selectedCustForDamage.bottlesOutstanding}).`);
    }

    try {
      const res = await authFetch(`/vendor/customers/${selectedCustForDamage.customerId}/damage`, {
        method: 'POST',
        body: JSON.stringify({
          jarCount: count,
          penaltyAmount: damagePenaltyAmount !== '' ? Number(damagePenaltyAmount) : 0,
          notes: damageNotes,
          deductFromDeposit: damageDeductDeposit
        })
      });

      if (res.success) {
        setSuccess(res.message || 'Damaged jar write-off recorded successfully.');
        setShowDamageJarModal(false);
        setSelectedCustForDamage(null);
        fetchData();
      } else {
        setError(res.message || 'Failed to record damaged jar.');
      }
    } catch (err) {
      setError('Connection failure while recording damaged jar.');
    }
  };

  // Security Deposit Refund Handlers
  const handleOpenRefundModal = (customer) => {
    setError('');
    setSuccess('');
    setSelectedCustForDamage(customer);
    setRefundDepositAmount(customer.securityDeposit || '');
    setRefundAdjustBalance(false);
    setRefundNotes('');
    setShowRefundDepositModal(true);
  };

  const handleSubmitRefund = async (e) => {
    e.preventDefault();
    if (!selectedCustForDamage) return;
    setError('');
    setSuccess('');

    const amt = Number(refundDepositAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return setError('Please enter a valid refund amount.');
    }

    try {
      const res = await authFetch(`/vendor/customers/${selectedCustForDamage.customerId}/refund-deposit`, {
        method: 'POST',
        body: JSON.stringify({
          amount: amt,
          adjustWithBalance: refundAdjustBalance,
          notes: refundNotes
        })
      });

      if (res.success) {
        setSuccess(res.message || 'Security deposit refund processed successfully.');
        setShowRefundDepositModal(false);
        setSelectedCustForDamage(null);
        fetchData();
      } else {
        setError(res.message || 'Failed to process deposit refund.');
      }
    } catch (err) {
      setError('Connection failure while processing deposit refund.');
    }
  };

  const handleOpenBalanceModal = (customer) => {
    setError('');
    setSuccess('');
    setSelectedCustomerForBalance(customer);
    setCustomerBalanceInput(String(customer.balance ?? 0));
    setShowBalanceModal(true);
  };

  const handleSubmitCustomerBalance = async (e) => {
    e.preventDefault();
    if (!selectedCustomerForBalance) return;
    const balance = Number(customerBalanceInput);
    if (!Number.isFinite(balance)) {
      return setError('Please enter a valid customer balance.');
    }

    setError('');
    setSuccess('');
    try {
      const res = await authFetch(`/vendor/customers/${selectedCustomerForBalance.customerId}`, {
        method: 'PUT',
        body: JSON.stringify({ balance })
      });

      if (res.success) {
        setShowBalanceModal(false);
        setSelectedCustomerForBalance(null);
        setSuccess(`Balance updated for ${selectedCustomerForBalance.name}.`);
        await fetchData();
      } else {
        setError(res.message || 'Failed to update customer balance.');
      }
    } catch (err) {
      setError('Connection failure while updating customer balance.');
    }
  };

  // Handle record purchase / stock inward
  const handleRecordPurchase = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!purchaseProdId) return setError('Please select a product to purchase');
    const qty = Number(purchaseQty);
    if (!Number.isInteger(qty) || qty <= 0) return setError('Quantity must be a positive whole number');

    const unitCostNum = Number(purchaseUnitCost || 0);
    const totalAmountNum = Number(purchaseTotalAmount) > 0 ? Number(purchaseTotalAmount) : unitCostNum * qty;
    const amountPaidNum = Math.min(Math.max(Number(purchaseAmountPaid || 0), 0), totalAmountNum);

    try {
      const res = await authFetch('/purchases', {
        method: 'POST',
        body: JSON.stringify({
          productId: purchaseProdId,
          quantity: qty,
          unitCost: unitCostNum,
          totalAmount: totalAmountNum,
          amountPaid: amountPaidNum,
          supplierName: purchaseSupplier,
          invoiceNumber: purchaseInvoice,
          purchaseDate: purchaseDate ? new Date(purchaseDate).toISOString() : new Date().toISOString(),
          notes: purchaseNotes
        })
      });

      if (res.success) {
        setSuccess(res.message || 'Purchase successfully recorded and stock added!');
        setShowPurchaseModal(false);
        setPurchaseProdId('');
        setPurchaseQty('');
        setPurchaseSupplier('');
        setPurchaseUnitCost('');
        setPurchaseTotalAmount('');
        setPurchaseAmountPaid('');
        setPurchaseInvoice('');
        setPurchaseNotes('');
        setPurchaseDate('');
        fetchData();
      } else {
        setError(res.message || 'Failed to record purchase');
      }
    } catch (err) {
      setError('Connection failure');
    }
  };

  const handleOpenSupplierTransactionModal = (transaction = null, defaultSupplierName = '') => {
    const prefillSupplier = typeof defaultSupplierName === 'string' ? defaultSupplierName : '';
    setSupplierTransactionEditTarget(transaction);
    setSupplierTransactionName(transaction?.supplierName || prefillSupplier);
    setSupplierTransactionInvoice(transaction?.invoiceNumber || '');
    setSupplierTransactionDate(
      transaction?.transactionDate ? getDateInputValue(new Date(transaction.transactionDate)) : getDateInputValue()
    );
    setSupplierTransactionTotal(transaction ? String(transaction.totalAmount) : '');
    setSupplierTransactionInitialPaid(transaction ? String(transaction.amountPaid) : '');
    setSupplierTransactionPaymentMethod('cash');
    setSupplierTransactionNotes(transaction?.notes || '');
    setError('');
    setSuccess('');
    setShowSupplierTransactionModal(true);
  };

  const handleCreateSupplierTransaction = async (e) => {
    e.preventDefault();
    const totalAmount = Number(supplierTransactionTotal);
    const amountPaid = Number(supplierTransactionInitialPaid || 0);
    const transactionId = getSupplierTransactionId(supplierTransactionEditTarget);
    if (!supplierTransactionName.trim()) return setError('Supplier name is required.');
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) return setError('Enter a total amount greater than zero.');
    if (supplierTransactionEditTarget && !isValidSupplierTransactionId(transactionId)) {
      return setError('This transaction has no valid ID. Refresh the supplier list and try again.');
    }
    if (!supplierTransactionEditTarget && (!Number.isFinite(amountPaid) || amountPaid < 0 || amountPaid > totalAmount)) {
      return setError('Initial payment must be between zero and the total amount.');
    }
    if (supplierTransactionEditTarget && (!Number.isFinite(amountPaid) || amountPaid < 0 || amountPaid > totalAmount)) {
      return setError('Amount paid must be between zero and the total amount.');
    }

    setError('');
    setSuccess('');
    try {
      const payload = {
        supplierName: supplierTransactionName.trim(),
        invoiceNumber: supplierTransactionInvoice.trim(),
        transactionDate: supplierTransactionDate,
        totalAmount,
        amountPaid,
        notes: supplierTransactionNotes.trim()
      };
      if (!supplierTransactionEditTarget) {
        payload.paymentMethod = supplierTransactionPaymentMethod;
      }
      const result = await authFetch(
        supplierTransactionEditTarget
          ? `/vendor/supplier-transactions/${transactionId}`
          : '/vendor/supplier-transactions',
        {
          method: supplierTransactionEditTarget ? 'PUT' : 'POST',
          body: JSON.stringify(payload)
        }
      );
      if (!result.success) {
        setError(result.message || 'Could not create the supplier transaction.');
        return;
      }

      setShowSupplierTransactionModal(false);
      setSupplierTransactionEditTarget(null);
      setSuccess(supplierTransactionEditTarget ? 'Supplier transaction updated.' : 'Supplier transaction recorded.');
      await fetchData();
    } catch (err) {
      console.error('Failed to create supplier transaction:', err);
      setError('Connection failure while recording supplier transaction.');
    }
  };

  const handleDeleteSupplierTransaction = async (transaction) => {
    const transactionId = getSupplierTransactionId(transaction);
    if (!isValidSupplierTransactionId(transactionId)) {
      setError('This transaction has no valid ID. Refresh the supplier list and try again.');
      return;
    }
    const reference = transaction.invoiceNumber || `TRX-${transactionId.slice(-6).toUpperCase()}`;
    if (!window.confirm(`Delete supplier transaction ${reference} and its payment history? This cannot be undone.`)) return;
    setError('');
    setSuccess('');
    try {
      const result = await authFetch(`/vendor/supplier-transactions/${transactionId}`, {
        method: 'DELETE'
      });
      if (!result.success) {
        setError(result.message || 'Could not delete the supplier transaction.');
        return;
      }
      setExpandedSupplierTransactionId('');
      setSuccess('Supplier transaction deleted.');
      await fetchData();
    } catch (err) {
      console.error('Failed to delete supplier transaction:', err);
      setError('Connection failure while deleting supplier transaction.');
    }
  };

  const handleOpenSupplierManagerModal = () => {
    setError('');
    setShowSupplierManagerModal(true);
  };

  const handleOpenSupplierNameModal = (supplierOrName = '') => {
    const supplierObj = typeof supplierOrName === 'string'
      ? suppliers.find((s) => s.name.toLowerCase() === supplierOrName.toLowerCase())
      : supplierOrName;
    const targetName = typeof supplierOrName === 'string' ? supplierOrName : (supplierObj?.name || '');
    setSupplierNameEditTarget(targetName);
    setSupplierNameInput(targetName);
    setSupplierPhoneInput(supplierObj?.phone || '');
    setSupplierAddressInput(supplierObj?.address || '');
    setError('');
    setShowSupplierNameModal(true);
  };

  const handleRenameSupplier = async (event) => {
    event.preventDefault();
    const newSupplierName = supplierNameInput.trim();
    const phone = supplierPhoneInput.trim();
    const address = supplierAddressInput.trim();
    if (!newSupplierName || newSupplierName.length > 120) {
      setError('Supplier name is required and must be 120 characters or fewer.');
      return;
    }
    const isEditingSupplier = Boolean(supplierNameEditTarget);

    setError('');
    setSuccess('');
    try {
      const result = await authFetch('/vendor/supplier-transactions/suppliers', {
        method: isEditingSupplier ? 'PUT' : 'POST',
        body: JSON.stringify(isEditingSupplier
          ? { supplierName: supplierNameEditTarget, newSupplierName, phone, address }
          : { supplierName: newSupplierName, phone, address })
      });
      if (!result.success) {
        setError(result.message || (isEditingSupplier ? 'Could not update the supplier.' : 'Could not add the supplier.'));
        return;
      }

      setShowSupplierNameModal(false);
      setSupplierNameEditTarget('');
      if (isEditingSupplier && selectedSupplierName.toLowerCase() === supplierNameEditTarget.toLowerCase()) {
        setSelectedSupplierName(newSupplierName);
      }
      setSuccess(isEditingSupplier ? 'Supplier updated.' : 'Supplier added.');
      await fetchData();
    } catch (err) {
      console.error('Failed to save supplier:', err);
      setError('Connection failure while saving the supplier.');
    }
  };

  const handleDeleteSupplier = async (supplier) => {
    if (!supplier?.name) return;
    const transactionCount = supplier.transactionCount || 0;
    const supplierPaymentCount = supplier.supplierPayments?.length || 0;
    if (!window.confirm(
      `Remove supplier "${supplier.name}" and all ${transactionCount} bills, ${supplierPaymentCount} supplier-level payments, and related payment history? This cannot be undone. Stock purchases are not affected.`
    )) return;

    setError('');
    setSuccess('');
    try {
      const result = await authFetch('/vendor/supplier-transactions/suppliers', {
        method: 'DELETE',
        body: JSON.stringify({ supplierName: supplier.name })
      });
      if (!result.success) {
        setError(result.message || 'Could not remove the supplier.');
        return;
      }

      if (selectedSupplierName.toLowerCase() === supplier.name.toLowerCase()) {
        setSelectedSupplierName('');
        if (activeTab === 'supplierDetails') setActiveTab('suppliers');
      }
      setSuccess('Supplier and its transactions removed.');
      await fetchData();
    } catch (err) {
      console.error('Failed to remove supplier:', err);
      setError('Connection failure while removing the supplier.');
    }
  };

  const handleOpenSupplierPaymentModal = (transaction) => {
    setSelectedSupplierTransaction(transaction);
    setSupplierPaymentAmount('');
    setSupplierPaymentDate(getDateInputValue());
    setSupplierPaymentMethod('cash');
    setSupplierPaymentNotes('');
    setError('');
    setSuccess('');
  };

  const handleAddSupplierPayment = async (e) => {
    e.preventDefault();
    if (!selectedSupplierTransaction) return;
    const transactionId = getSupplierTransactionId(selectedSupplierTransaction);
    if (!isValidSupplierTransactionId(transactionId)) {
      setError('This transaction has no valid ID. Refresh the supplier list and try again.');
      return;
    }
    const amount = Number(supplierPaymentAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return setError('Enter a payment amount greater than zero.');
    }
    if (amount > Number(selectedSupplierTransaction.balanceAmount || 0)) {
      return setError('Payment cannot exceed the remaining balance.');
    }

    setError('');
    setSuccess('');
    try {
      const result = await authFetch(
        `/vendor/supplier-transactions/${transactionId}/payments`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount,
            paymentDate: supplierPaymentDate,
            paymentMethod: supplierPaymentMethod,
            notes: supplierPaymentNotes.trim()
          })
        }
      );
      if (!result.success) {
        setError(result.message || 'Could not record this supplier payment.');
        return;
      }

      setSelectedSupplierTransaction(null);
      setSuccess('Supplier payment recorded.');
      await fetchData();
    } catch (err) {
      console.error('Failed to record supplier payment:', err);
      setError('Connection failure while recording supplier payment.');
    }
  };

  const handleOpenSupplierBalancePaymentModal = (defaultSupplierName = '') => {
    const preferredName = typeof defaultSupplierName === 'string' ? defaultSupplierName : '';
    const preferredSupplier = preferredName
      ? suppliers.find((supplier) => supplier.name.toLowerCase() === preferredName.toLowerCase())
      : null;
    const firstSupplierWithBalance = preferredSupplier || suppliers.find((supplier) => supplier.balanceAmount > 0);
    setSupplierBalancePaymentSupplierName(firstSupplierWithBalance?.name || '');
    setSupplierPaymentAmount('');
    setSupplierPaymentDate(getDateInputValue());
    setSupplierPaymentMethod('cash');
    setError('');
    setSuccess('');
    setShowSupplierBalancePaymentModal(true);
  };

  const handleRecordSupplierBalancePayment = async (event) => {
    event.preventDefault();
    const amount = Number(supplierPaymentAmount);
    if (!supplierBalancePaymentTarget) {
      setError('Select a supplier with an outstanding balance.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a payment amount greater than zero.');
      return;
    }
    if (amount > supplierBalancePaymentTarget.balanceAmount) {
      setError('Payment cannot exceed the supplier outstanding balance.');
      return;
    }

    setError('');
    setSuccess('');
    try {
      const result = await authFetch('/vendor/supplier-transactions/supplier-payments', {
        method: 'POST',
        body: JSON.stringify({
          supplierName: supplierBalancePaymentTarget.name,
          amount,
          paymentDate: supplierPaymentDate,
          paymentMethod: supplierPaymentMethod
        })
      });
      if (!result.success) {
        setError(result.message || 'Could not record this supplier payment.');
        return;
      }

      setShowSupplierBalancePaymentModal(false);
      setSuccess('Supplier payment recorded against the overall balance.');
      await fetchData();
    } catch (err) {
      console.error('Failed to record supplier balance payment:', err);
      setError('Connection failure while recording supplier payment.');
    }
  };

  // Handle link/add customer
  const handleAddCustomer = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!custPhone) return setError('Customer phone number is required');
    if (custPhone.length !== 10) return setError('Customer phone number must be exactly 10 digits');

    try {
      const res = await authFetch('/vendor/customers', {
        method: 'POST',
        body: JSON.stringify({
          phone: custPhone,
          name: custName || undefined,
          address: custAddress || undefined
        })
      });

      if (res.success) {
        setSuccess('Customer linked successfully!');
        setCustPhone('');
        setCustName('');
        setCustAddress('');
        setShowNewCustFields(false);
        setShowCustomerModal(false);
        fetchData();
      } else {
        if (res.message.includes('does not exist')) {
          setShowNewCustFields(true);
          setError('Phone number is not registered yet. Please enter Name to create profile.');
        } else {
          setError(res.message);
        }
      }
    } catch (err) {
      setError('Connection failure');
    }
  };

  // Handle log order (delivery)
  const handleAddOrder = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!selectedCustId || !selectedProdId || orderQty === '') {
      return setError('Please complete all delivery fields');
    }
    if (Number(orderQty) === 0 && Number(bottlesReturned) === 0) {
      return setError('Either delivery quantity or return quantity must be greater than 0');
    }
    if (Number(bottlesDelivered) > Number(orderQty)) {
      return setError('Delivered bottles cannot exceed the product quantity');
    }

    try {
      const res = await authFetch('/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerId: selectedCustId,
          products: [{ productId: selectedProdId, quantity: Number(orderQty) }],
          bottlesDelivered: Number(bottlesDelivered),
          bottlesReturned: Number(bottlesReturned),
          status: 'delivered' // Vendor logs delivery directly
        })
      });

      if (res.success) {
        setSuccess('Water delivery logged and customer balance updated!');
        setSelectedCustId('');
        setSelectedProdId('');
        setOrderQty(1);
        setBottlesDelivered(1);
        setBottlesReturned(0);
        setShowOrderModal(false);
        fetchData();
      } else {
        setError(res.message || 'Failed to log delivery');
      }
    } catch (err) {
      setError('Connection failure');
    }
  };

  // Handle log payment
  const handleAddPayment = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!payCustId || !payAmount) return setError('Customer and Amount are required');

    try {
      const res = await authFetch('/orders/payments', {
        method: 'POST',
        body: JSON.stringify({
          customerId: payCustId,
          amount: Number(payAmount),
          paymentMethod: payMethod,
          notes: payNotes
        })
      });

      if (res.success) {
        setSuccess('Payment recorded and customer balance deducted!');
        setPayCustId('');
        setPayAmount('');
        setPayNotes('');
        setShowPaymentModal(false);
        fetchData();
      } else {
        setError(res.message || 'Failed to record payment');
      }
    } catch (err) {
      setError('Connection failure');
    }
  };

  const handleOpenPaymentModal = () => {
    setError('');
    setSuccess('');
    setPayCustId('');
    setPayAmount('');
    setPayMethod('cash');
    setPayNotes('');
    setShowPaymentModal(true);
  };

  const handleProcessOrder = async (orderId, action, delQty, retQty, paymentMethod, paymentAmount) => {
    try {
      const res = await authFetch(`/orders/${orderId}/status`, {
        method: 'PUT',
        body: JSON.stringify({
          status: action,
          bottlesDelivered: Number(delQty || 0),
          bottlesReturned: Number(retQty || 0),
          paymentMethod: paymentMethod || 'due',
          paymentAmount: paymentMethod === 'cash' ? Number(paymentAmount || 0) : 0
        })
      });

      if (res.success) {
        setSuccess(`Order successfully marked as ${action}!`);
        fetchData();
        return { success: true };
      } else {
        return { success: false, message: res.message || 'Failed to process order' };
      }
    } catch (err) {
      return { success: false, message: 'Connection failure' };
    }
  };

  const handleAssignAgent = async (orderId, agentId) => {
    setError('');
    setSuccess('');
    try {
      const res = await authFetch(`/vendor/orders/${orderId}/agent`, {
        method: 'PUT',
        body: JSON.stringify({ agentId: agentId || null })
      });
      if (!res.success) {
        setError(res.message || 'Failed to update delivery assignment');
        return;
      }
      setSuccess(agentId ? 'Delivery agent assigned.' : 'Delivery agent unassigned.');
      await fetchData();
    } catch (err) {
      setError('Connection failure');
    }
  };

  const handleViewRecords = async (cust) => {
    setSelectedCustForRecords(cust);
    setRecordsSubTab('orders');
    setRecordsOrderPage(1);
    setRecordsPaymentPage(1);
    setError('');
    setSuccess('');
    setActiveTab('customerRecords');
  };

  const handleOpenProcessReqModal = (order) => {
    const totalQty = order.products.reduce((acc, curr) => acc + curr.quantity, 0);
    setProcessingOrder(order);
    setReqTotalQty(totalQty);
    setReqBottlesDelivered(totalQty);
    setReqBottlesReturned(0);
    setReqPaymentMethod('due');
    setReqPaymentAmount(order.totalAmount || 0);
    setReqError('');
    setShowProcessReqModal(true);
  };

  const handleConfirmProcessReq = async (e) => {
    e.preventDefault();
    if (!processingOrder) return;
    const del = Number(reqBottlesDelivered);
    const ret = Number(reqBottlesReturned);
    if (del > reqTotalQty) {
      setReqError(`Delivered bottles cannot exceed the requested quantity (${reqTotalQty}).`);
      return;
    }
    const result = await handleProcessOrder(processingOrder._id, 'delivered', del, ret, reqPaymentMethod, reqPaymentAmount);
    if (result.success) {
      setShowProcessReqModal(false);
      setProcessingOrder(null);
    } else {
      setReqError(result.message);
    }
  };

  const handleDownloadPDF = (customerId = '') => {
    const token = localStorage.getItem('token');
    const params = new URLSearchParams();
    if (customerId) {
      params.append('customerId', customerId);
    }
    if (token) {
      params.append('token', token);
    }
    window.open(`${API_URL}/orders/pdf-report?${params.toString()}`, '_blank');
  };

  // Initiate Razorpay checkout for chosen subscription plan
  const handleSubscribePlan = async (plan) => {
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const isLoaded = await loadRazorpayScript();
      if (!isLoaded) {
        setError('Failed to load Razorpay SDK. Verify internet connectivity.');
        setLoading(false);
        return;
      }

      const res = await authFetch('/payment/create-order', {
        method: 'POST',
        body: JSON.stringify({ planId: plan._id })
      });

      if (!res.success) {
        setError(res.message || 'Failed to initiate checkout order.');
        setLoading(false);
        return;
      }

      const { orderId, amount, currency, keyId } = res;

      const options = {
        key: keyId,
        amount: amount,
        currency: currency,
        name: import.meta.env.VITE_PROJECT_NAME || 'H2O Delivery Management',
        description: `Purchase subscription: ${plan.name}`,
        order_id: orderId,
        handler: async function (response) {
          setLoading(true);
          try {
            const verifyRes = await authFetch('/payment/verify', {
              method: 'POST',
              body: JSON.stringify({
                planId: plan._id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_signature: response.razorpay_signature
              })
            });

            if (verifyRes.success) {
              setSuccess('Subscription plan activated successfully!');
              fetchData(); // reload status
            } else {
              setError(verifyRes.message || 'Cryptographic signature verification failed.');
            }
          } catch (err) {
            setError('Verification request failed.');
          } finally {
            setLoading(false);
          }
        },
        prefill: {
          name: '',
          email: '',
          contact: ''
        },
        theme: {
          color: '#0286c7'
        },
        modal: {
          ondismiss: function () {
            setLoading(false);
          }
        }
      };

      const rzpInstance = new window.Razorpay(options);
      rzpInstance.open();

    } catch (err) {
      setError('Checkout initiation failure');
      setLoading(false);
    }
  };

  const isSubActive = subStatus && subStatus.active;
  const pendingOrdersCount = (orders || []).filter(o => o.status === 'pending').length;
  const lowStockCount = (products || []).filter(p => Number(p.stock || 0) < 5).length;
  const suppliers = (supplierTransactions || []).reduce((list, transaction) => {
    const name = String(transaction.supplierName || '').trim();
    const existing = list.find((supplier) => supplier.name.toLowerCase() === name.toLowerCase());
    const transactionDate = transaction.transactionDate ? new Date(transaction.transactionDate) : null;
    const totalAmount = Number(transaction.totalAmount || 0);
    const amountPaid = Number(transaction.amountPaid || 0);

    if (existing) {
      existing.totalAmount += totalAmount;
      existing.amountPaid += amountPaid;
      existing.balanceAmount += Math.max(
        totalAmount - amountPaid,
        0
      );
      existing.transactionCount += 1;
      existing.transactions.push(transaction);
      if (transactionDate && (!existing.lastTransactionDate || transactionDate > existing.lastTransactionDate)) {
        existing.lastTransactionDate = transactionDate;
      }
      return list;
    }

    list.push({
      name,
      totalAmount,
      amountPaid,
      balanceAmount: Math.max(
        totalAmount - amountPaid,
        0
      ),
      transactionCount: 1,
      lastTransactionDate: transactionDate,
      transactions: [transaction],
      supplierPayments: []
    });
    return list;
  }, []).sort((a, b) => b.totalAmount - a.totalAmount);
  (supplierPayments || []).forEach((payment) => {
    const name = String(payment.supplierName || '').trim();
    if (!name) return;
    let supplier = suppliers.find((item) => item.name.toLowerCase() === name.toLowerCase());
    if (!supplier) {
      supplier = {
        name,
        totalAmount: 0,
        amountPaid: 0,
        balanceAmount: 0,
        transactionCount: 0,
        lastTransactionDate: null,
        transactions: [],
        supplierPayments: []
      };
      suppliers.push(supplier);
    }

    const amount = Number(payment.amount || 0);
    const paymentDate = payment.paymentDate ? new Date(payment.paymentDate) : null;
    supplier.amountPaid += amount;
    supplier.balanceAmount = Math.max(supplier.balanceAmount - amount, 0);
    supplier.supplierPayments.push(payment);
    if (paymentDate && (!supplier.lastTransactionDate || paymentDate > supplier.lastTransactionDate)) {
      supplier.lastTransactionDate = paymentDate;
    }
  });
  (supplierProfiles || []).forEach((profile) => {
    const name = String(profile.name || '').trim();
    if (!name) return;
    const existing = suppliers.find((supplier) => supplier.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      existing.phone = profile.phone || '';
      existing.address = profile.address || '';
      return;
    }
    suppliers.push({
      name,
      phone: profile.phone || '',
      address: profile.address || '',
      totalAmount: 0,
      amountPaid: 0,
      balanceAmount: 0,
      transactionCount: 0,
      lastTransactionDate: null,
      transactions: [],
      supplierPayments: []
    });
  });
  suppliers.sort((a, b) => b.totalAmount - a.totalAmount);
  const supplierCount = suppliers.length;
  const selectedSupplier = suppliers.find(
    (supplier) => supplier.name.toLowerCase() === selectedSupplierName.toLowerCase()
  );
  const supplierBalancePaymentTarget = suppliers.find(
    (supplier) => supplier.name.toLowerCase() === supplierBalancePaymentSupplierName.toLowerCase()
  );
  const supplierLedgerCutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
  const selectedSupplierTransactions = selectedSupplier
    ? [...selectedSupplier.transactions].filter((transaction) => {
      const transactionTime = new Date(transaction.transactionDate || transaction.createdAt).getTime();
      return Number.isFinite(transactionTime) && transactionTime >= supplierLedgerCutoff;
    }).sort(
      (a, b) => new Date(b.transactionDate || b.createdAt) - new Date(a.transactionDate || a.createdAt)
    )
    : [];
  const selectedSupplierPayments = selectedSupplier
    ? [...selectedSupplier.supplierPayments]
      .filter((payment) => {
        const paymentTime = new Date(payment.paymentDate || payment.createdAt).getTime();
        return Number.isFinite(paymentTime) && paymentTime >= supplierLedgerCutoff;
      })
      .sort((a, b) => new Date(b.paymentDate || b.createdAt) - new Date(a.paymentDate || a.createdAt))
    : [];
  const supplierLedgerPageSize = 10;
  const supplierLedgerPageCount = Math.max(1, Math.ceil(selectedSupplierTransactions.length / supplierLedgerPageSize));
  const supplierPaymentLedgerPageCount = Math.max(1, Math.ceil(selectedSupplierPayments.length / supplierLedgerPageSize));
  const currentSupplierLedgerPage = Math.min(supplierLedgerPage, supplierLedgerPageCount);
  const currentSupplierPaymentLedgerPage = Math.min(supplierPaymentLedgerPage, supplierPaymentLedgerPageCount);
  const paginatedSupplierTransactions = selectedSupplierTransactions.slice(
    (currentSupplierLedgerPage - 1) * supplierLedgerPageSize,
    currentSupplierLedgerPage * supplierLedgerPageSize
  );
  const paginatedSupplierPayments = selectedSupplierPayments.slice(
    (currentSupplierPaymentLedgerPage - 1) * supplierLedgerPageSize,
    currentSupplierPaymentLedgerPage * supplierLedgerPageSize
  );
  useEffect(() => {
    setSupplierLedgerPage(1);
    setSupplierPaymentLedgerPage(1);
    setExpandedSupplierTransactionId('');
  }, [selectedSupplierName]);
  const userInitials = user?.name
    ? user.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
    : 'VA';

  const isItemActive = (id) => {
    if (id === 'customers') return activeTab === 'customers' || activeTab === 'customerRecords';
    if (id === 'suppliers') return activeTab === 'suppliers' || activeTab === 'supplierDetails';
    return activeTab === id;
  };

  const navSections = [
    {
      title: 'CORE',
      items: [
        {
          id: 'overview',
          label: 'Overview',
          icon: <Activity size={17} />,
          badge: null
        },
        {
          id: 'subscription',
          label: 'Subscription',
          icon: <Calendar size={17} />,
          badge: isSubActive
            ? { label: 'Active', color: 'emerald' }
            : { label: 'Inactive', color: 'rose' }
        }
      ]
    },
    {
      title: 'CATALOG & INVENTORY',
      items: [
        {
          id: 'products',
          label: 'Products',
          icon: <Package size={17} />,
          requiresSub: true,
          badge: products.length > 0 ? { label: products.length, color: 'slate' } : null
        },
        {
          id: 'inventory',
          label: 'Inventory',
          icon: <Boxes size={17} />,
          requiresSub: true,
          badge: lowStockCount > 0 ? { label: `${lowStockCount} low`, color: 'amber' } : null
        },
        {
          id: 'purchases',
          label: 'Purchases',
          icon: <ShoppingBag size={17} />,
          requiresSub: true,
          badge: purchases.length > 0 ? { label: purchases.length, color: 'slate' } : null
        },
        {
          id: 'suppliers',
          label: 'Suppliers',
          icon: <Building size={17} />,
          requiresSub: true,
          badge: supplierCount > 0 ? { label: supplierCount, color: 'slate' } : null
        }
      ]
    },
    {
      title: 'OPERATIONS',
      items: [
        {
          id: 'customers',
          label: 'Customers',
          icon: <Users size={17} />,
          requiresSub: true,
          badge: customers.length > 0 ? { label: customers.length, color: 'slate' } : null
        },
        {
          id: 'deliveries',
          label: 'Sales',
          icon: <Truck size={17} />,
          requiresSub: true,
          badge: pendingOrdersCount > 0 ? { label: `${pendingOrdersCount} new`, color: 'sky', pulse: true } : null
        },
        {
          id: 'agents',
          label: 'Delivery Agents',
          icon: <UserCheck size={17} />,
          badge: agents.length > 0 ? { label: agents.length, color: 'slate' } : null
        }
      ]
    },
    {
      title: 'FINANCE & INSIGHTS',
      items: [
        {
          id: 'profitLoss',
          label: 'Profit & Loss',
          icon: <TrendingUp size={17} />,
          requiresSub: true,
          badge: { label: 'New', color: 'emerald' }
        },
        {
          id: 'payments',
          label: 'Collect Payments',
          icon: <DollarSign size={17} />,
          requiresSub: true,
          badge: null
        }
      ]
    },
    {
      title: 'SYSTEM',
      items: [
        {
          id: 'settings',
          label: 'Settings',
          icon: <Settings size={17} />,
          badge: null
        }
      ]
    }
  ];

  // Analytics calculations based on selected timeframe
  const getFilteredAnalyticsData = () => {
    const now = new Date();
    
    // Today date boundaries (local timezone)
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

    // Yesterday date boundaries
    const yesterdayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterdayEnd = todayStart;

    // Last Month (past 30 days) boundary
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    let filteredOrders = [];
    let filteredPayments = [];

    if (analyticsTimeframe === 'today') {
      filteredOrders = orders.filter(o => {
        const d = new Date(o.createdAt);
        return d >= todayStart && d < todayEnd;
      });
      filteredPayments = payments.filter(p => {
        const d = new Date(p.paymentDate);
        return d >= todayStart && d < todayEnd;
      });
    } else if (analyticsTimeframe === 'yesterday') {
      filteredOrders = orders.filter(o => {
        const d = new Date(o.createdAt);
        return d >= yesterdayStart && d < yesterdayEnd;
      });
      filteredPayments = payments.filter(p => {
        const d = new Date(p.paymentDate);
        return d >= yesterdayStart && d < yesterdayEnd;
      });
    } else {
      // month (last 30 days)
      filteredOrders = orders.filter(o => {
        const d = new Date(o.createdAt);
        return d >= thirtyDaysAgo;
      });
      filteredPayments = payments.filter(p => {
        const d = new Date(p.paymentDate);
        return d >= thirtyDaysAgo;
      });
    }

    // 1. Water Supplied (delivered bottles count)
    const waterSupplied = filteredOrders
      .filter(o => o.status === 'delivered')
      .reduce((acc, curr) => acc + (curr.bottlesDelivered || 0), 0);

    // 2. Total Orders Received
    const totalOrders = filteredOrders.length;

    // 3. Payments Collected
    const paymentsCollected = filteredPayments
      .reduce((acc, curr) => acc + (curr.amount || 0), 0);


    // Grouping for Today/Yesterday Slot Bar Chart
    const slotBottles = { Morning: 0, Afternoon: 0, Evening: 0, Other: 0 };
    filteredOrders.filter(o => o.status === 'delivered').forEach(o => {
      const slot = o.deliverySlot ? o.deliverySlot.toLowerCase() : '';
      const qty = Number(o.bottlesDelivered) || 0;
      if (slot.includes('morning') || slot.includes('8 am')) {
        slotBottles.Morning += qty;
      } else if (slot.includes('afternoon') || slot.includes('12 pm')) {
        slotBottles.Afternoon += qty;
      } else if (slot.includes('evening') || slot.includes('4 pm')) {
        slotBottles.Evening += qty;
      } else {
        // Fallback to time of creation
        const hour = new Date(o.createdAt).getHours();
        if (hour < 12) slotBottles.Morning += qty;
        else if (hour < 16) slotBottles.Afternoon += qty;
        else if (hour < 20) slotBottles.Evening += qty;
        else slotBottles.Other += qty;
      }
    });

    // Grouping for Today/Yesterday Payment Method
    const payMethods = { Cash: 0, Online: 0, Other: 0 };
    filteredPayments.forEach(p => {
      const method = p.paymentMethod ? p.paymentMethod.toLowerCase() : 'cash';
      const amt = Number(p.amount) || 0;
      if (method === 'cash') payMethods.Cash += amt;
      else if (method === 'online') payMethods.Online += amt;
      else payMethods.Other += amt;
    });

    // Grouping for 30 Days trend
    const trendData = [];
    if (analyticsTimeframe === 'month') {
      for (let i = 29; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateString = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        const dateKey = d.toDateString();

        const dayOrders = filteredOrders.filter(o => {
          const od = new Date(o.createdAt || o.deliveryDate);
          return od.toDateString() === dateKey && o.status === 'delivered';
        });

        const dayPayments = filteredPayments.filter(p => {
          const pd = new Date(p.paymentDate);
          return pd.toDateString() === dateKey;
        });

        const supplied = dayOrders.reduce((acc, curr) => acc + Number(curr.bottlesDelivered || 0), 0);
        const paymentsVal = dayPayments.reduce((acc, curr) => acc + Number(curr.amount || 0), 0);

        trendData.push({
          label: dateString,
          dateKey,
          supplied,
          payments: paymentsVal
        });
      }
    }


    return {
      waterSupplied,
      totalOrders,
      paymentsCollected,
      slotBottles,
      payMethods,
      trendData
    };
  };

  const {
    waterSupplied,
    totalOrders,
    paymentsCollected,
    slotBottles,
    payMethods,
    trendData
  } = getFilteredAnalyticsData();

  const now = Date.now();
  const thirtyDaysAgo = now - (30 * 24 * 60 * 60 * 1000);
  const recentOrders = orders.filter((order) => {
    const date = new Date(order.deliveryDate || order.createdAt).getTime();
    return Number.isFinite(date) && date >= thirtyDaysAgo && date <= now;
  });
  const displayedDeliveryOrders = deliveryLogFilter === 'today-delivered'
    ? recentOrders.filter((order) =>
      order.status === 'delivered' &&
      order.deliveryDate &&
      getIndiaDateKey(new Date(order.deliveryDate)) === getIndiaDateKey(new Date()))
    : recentOrders;
  const deliveryLogPageSize = 20;
  const deliveryLogTotalPages = Math.max(
    1,
    Math.ceil(displayedDeliveryOrders.length / deliveryLogPageSize)
  );
  const currentDeliveryLogPage = Math.min(deliveryLogPage, deliveryLogTotalPages);
  const deliveryLogPageOrders = displayedDeliveryOrders.slice(
    (currentDeliveryLogPage - 1) * deliveryLogPageSize,
    currentDeliveryLogPage * deliveryLogPageSize
  );
  const recentPayments = payments.filter((payment) => {
    const date = new Date(payment.paymentDate).getTime();
    return Number.isFinite(date) && date >= thirtyDaysAgo && date <= now;
  });

  const pendingRequestsSection = (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-white flex flex-wrap items-center gap-2">
        <Truck size={18} className="text-sky-400" />
        Pending Delivery Requests from Clients
        {!isSubActive && (
          <span className="text-[10px] uppercase tracking-wider text-amber-400 font-bold bg-amber-500/10 px-2.5 py-0.5 border border-amber-500/20 rounded-full animate-pulse">
            Actions Locked (Subscription Ended)
          </span>
        )}
      </h2>
      <div className="glass-panel rounded-2xl overflow-hidden border border-marine-800">
        <div className="p-4 bg-marine-card/50 border-b border-marine-800 text-xs font-bold text-slate-400 uppercase">
          Requests Queue
        </div>
        <div className="divide-y divide-marine-800/40">
          {orders.filter(o => o.status === 'pending').map((o) => (
            <div key={o._id} className="p-4 flex flex-col md:flex-row justify-between md:items-center gap-4 hover:bg-marine-card/10 transition-colors">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-white">{o.customerId?.name}</span>
                  {o.deliverySlot && (
                    <span className="text-[10px] font-mono px-2 py-0.5 bg-sky-500/10 border border-sky-500/20 text-sky-400 rounded-full" title="Preferred delivery slot">
                      {o.deliverySlot}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  Phone: {o.customerId?.phone} | Products:{' '}
                  <span className="text-slate-300 font-medium">
                    {o.products.map((p) => {
                      const requested = p.requestedQuantity ?? p.quantity;
                      const delivered = p.deliveredQuantity ?? (o.status === 'delivered' ? p.quantity : null);
                      return `${p.name} (${delivered !== null && delivered !== requested ? `${delivered}/${requested}` : `x${requested}`})`;
                    }).join(', ')}
                  </span>
                </div>
                {o.deliveryAddress && (
                  <div className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                    <MapPin size={12} className="text-sky-400 shrink-0" />
                    <span>Delivery Address: <span className="text-slate-300 font-semibold">{o.deliveryAddress}</span></span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 self-end md:self-center">
                <button
                  disabled={!isSubActive}
                  onClick={() => handleOpenProcessReqModal(o)}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 border border-emerald-500/20 text-white rounded text-xs font-semibold cursor-pointer transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  title={!isSubActive ? "Please purchase a plan to unlock actions" : ""}
                >
                  Mark Delivered
                </button>
                <button
                  disabled={!isSubActive}
                  onClick={() => handleProcessOrder(o._id, 'cancelled')}
                  className="px-3 py-1.5 bg-rose-950/40 hover:bg-rose-900 border border-rose-900/30 text-rose-400 rounded text-xs font-semibold cursor-pointer transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  title={!isSubActive ? "Please purchase a plan to unlock actions" : ""}
                >
                  Cancel
                </button>
              </div>
            </div>
          ))}
          {orders.filter(o => o.status === 'pending').length === 0 && (
            <div className="p-6 text-center text-slate-500 text-sm">
              No pending water requests at this moment.
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (

    <div className="h-dvh overflow-hidden flex flex-col md:flex-row bg-marine-950 text-slate-100">
      
      {/* MOBILE HEADER BAR */}
      <header className="flex md:hidden items-center justify-between px-4 py-3 bg-marine-sidebar border-b border-marine-800 z-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-sky-600 to-cyan-500 flex items-center justify-center text-white shadow-xs">
            <Building size={16} className="text-white" />
          </div>
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white text-sm leading-tight">Vendor Panel</h2>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 tracking-wider uppercase font-semibold block">
              {import.meta.env.VITE_PROJECT_NAME || 'Distributor Console'}
            </span>
          </div>
        </div>
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-sky-600 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
        >
          {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>

      {/* MOBILE DRAWER BACKDROP */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-30 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR NAVIGATION (SLIDING DRAWER MENU) */}
      <aside className={`fixed inset-y-0 left-0 w-68 md:w-72 bg-marine-sidebar border-r border-marine-800 flex flex-col justify-between z-40 transition-transform duration-300 md:static md:translate-x-0 shrink-0 h-full ${
        sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
      }`}>
        {/* Header branding */}
        <div className="p-4 border-b border-marine-800/80 dark:border-white/5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-600 to-cyan-500 flex items-center justify-center text-white shadow-md shadow-sky-600/25 shrink-0">
                <Building size={20} className="text-white" />
                <span className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border-2 border-marine-sidebar ${
                  isSubActive ? 'bg-emerald-400' : 'bg-rose-400'
                }`} />
              </div>
              <div className="min-w-0">
                <h2 className="font-extrabold text-slate-900 dark:text-white text-sm truncate leading-tight">
                  {user?.name || 'Vendor Hub'}
                </h2>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className={`w-1.5 h-1.5 rounded-full ${isSubActive ? 'bg-emerald-500 animate-pulse' : 'bg-rose-400'}`} />
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 tracking-wider uppercase font-bold truncate">
                    {isSubActive ? (subStatus?.planName || 'Pro Plan') : 'Plan Inactive'}
                  </span>
                </div>
              </div>
            </div>
            {/* Close button for mobile */}
            <button
              onClick={() => setSidebarOpen(false)}
              className="p-1.5 md:hidden rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Navigation Items (Grouped with smooth scrollbar) */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4 scrollbar-thin">
          {navSections.map((section) => (
            <div key={section.title} className="space-y-1">
              <div className="px-3 pt-1 pb-1 text-[10px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                {section.title}
              </div>
              <div className="space-y-1">
                {section.items.map((item) => {
                  const active = isItemActive(item.id);
                  const disabled = item.requiresSub && !isSubActive;
                  return (
                    <button
                      key={item.id}
                      disabled={disabled}
                      onClick={() => {
                        setActiveTab(item.id);
                        setError('');
                        setSuccess('');
                        setSidebarOpen(false);
                      }}
                      className={`group relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        disabled
                          ? 'opacity-40 cursor-not-allowed text-slate-400 dark:text-slate-600'
                          : active
                          ? 'bg-gradient-to-r from-sky-600 to-cyan-600 text-white shadow-md shadow-sky-600/25 font-bold'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {/* Active indicator bar */}
                      {active && (
                        <span className="absolute left-1 top-2.5 bottom-2.5 w-1 rounded-full bg-white/90 shadow-xs" />
                      )}

                      {/* Icon */}
                      <span className={`shrink-0 transition-transform group-hover:scale-105 ${
                        active ? 'text-white' : 'text-slate-500 dark:text-slate-400 group-hover:text-sky-500'
                      }`}>
                        {item.icon}
                      </span>

                      {/* Label */}
                      <span className="truncate flex-1 text-left">{item.label}</span>

                      {/* Lock if requires active plan */}
                      {disabled && (
                        <Lock size={12} className="shrink-0 text-slate-400 opacity-60 ml-auto" />
                      )}

                      {/* Badge if available */}
                      {item.badge && (!item.requiresSub || isSubActive) && (
                        <span className={`shrink-0 ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.badge.color === 'emerald'
                            ? active ? 'bg-white/20 text-white' : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                            : item.badge.color === 'rose'
                            ? active ? 'bg-white/20 text-white' : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                            : item.badge.color === 'amber'
                            ? active ? 'bg-white/20 text-white' : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                            : item.badge.color === 'sky'
                            ? active ? 'bg-white/20 text-white' : 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/25'
                            : active ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        } ${item.badge.pulse ? 'animate-pulse' : ''}`}>
                          {item.badge.label}
                        </span>
                      )}

                      {/* Active chevron */}
                      {active && (
                        <ChevronRight size={13} className="ml-1 opacity-70 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer actions */}
        <div className="p-3 border-t border-marine-800/80 dark:border-white/5 space-y-2 bg-marine-sidebar/60">
          {/* Light/Dark Mode toggle button */}
          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Theme</span>
            <ThemeToggle />
          </div>

          {/* User profile / Name card */}
          <div className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-marine-800/80 dark:border-white/5 flex items-center gap-2.5 shadow-2xs">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-600 to-indigo-600 flex items-center justify-center text-xs font-bold text-white shadow-2xs shrink-0">
              {userInitials}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{user?.name || 'Vendor Admin'}</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{user?.phone || user?.email || 'vendor@water.com'}</p>
            </div>
          </div>

          {/* Action buttons (Sync & Logout) */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={() => { fetchData(); setSidebarOpen(false); }}
              className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 bg-white/50 dark:bg-slate-800/50 hover:bg-white dark:hover:bg-slate-800 border border-marine-800 dark:border-white/5 transition-all cursor-pointer shadow-2xs"
              title="Sync Dashboard"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Sync</span>
            </button>
            <button
              onClick={logout}
              className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 border border-rose-200 dark:border-rose-900/30 transition-all cursor-pointer shadow-2xs"
              title="Logout Account"
            >
              <LogOut size={13} />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="min-h-0 min-w-0 flex-1 p-4 md:p-8 overflow-y-auto">
        
        {/* Banner Alert for Expired/Inactive Subscriptions */}
        {!isSubActive && (
          <div className="flex items-center gap-4 p-4 mb-6 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300">
            <AlertTriangle className="shrink-0 animate-float" size={32} />
            <div>
              <h3 className="font-bold text-base">Dashboard Actions Locked</h3>
              <p className="text-xs text-amber-400/80 mt-0.5">
                No active subscription plan was found for your account. Please navigate to the Subscription tab to purchase or renew a plan to unlock your dashboard.
              </p>
            </div>
          </div>
        )}

        {/* Banner Notification */}
        {error && (
          <div className="p-4 mb-6 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm">
            {error}
          </div>
        )}
        {success && (
          <div className="p-4 mb-6 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm">
            {success}
          </div>
        )}

        {/* OVERVIEW PANEL */}
        {activeTab === 'overview' && (
          <section className="space-y-6 animate-tab-transition">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
              <div>
                <h1 className="text-xl md:text-2xl font-bold text-white">Vendor Overview</h1>
                <p className="text-xs md:text-sm text-slate-400 mt-1">Status overview, active stats, and subscription limits.</p>
              </div>
              {isSubActive && (
                <button
                  onClick={() => handleDownloadPDF()}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-sm font-semibold cursor-pointer transition-colors shadow-lg shadow-sky-950/40 self-start sm:self-center"
                >
                  <Download size={16} />
                  Download PDF Report
                </button>
              )}
            </div>

            {/* Quick Metrics Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

              {/* Card 2: Cumulative outstanding payments */}
              <button
                type="button"
                onClick={() => {
                  setCustomerFilter('payment_left');
                  setActiveTab('customers');
                }}
                className="glass-panel rounded-2xl p-6 border border-marine-800 hover:border-amber-500/40 transition-all text-left cursor-pointer"
                title="View customers with payment left"
              >
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">Outstanding Payments Left</span>
                  <IndianRupee size={18} className="text-amber-500" />
                </div>
                <div className="text-3xl font-extrabold text-slate-900 dark:text-white">
                  Rs. {getTotalOutstandingBalance(customers)}
                </div>
                <p className="text-[10px] text-slate-500 mt-2">Total unpaid balances; click to view customers with payment left.</p>
              </button>

              {/* Card 3: Outstanding Bottles */}
              <button
                type="button"
                onClick={() => {
                  setCustomerFilter('jar_left');
                  setActiveTab('customers');
                }}
                className="glass-panel rounded-2xl p-6 border border-marine-800 hover:border-teal-500/40 transition-all text-left cursor-pointer"
                title="View customers with jars left"
              >
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">Bottles Outstanding</span>
                  <Truck size={18} className="text-teal-400" />
                </div>
                <div className="text-3xl font-extrabold text-slate-900 dark:text-white">
                  {customers.reduce((acc, curr) => acc + curr.bottlesOutstanding, 0)} Bottles
                </div>
                <p className="text-[10px] text-slate-500 mt-2">Sum of empty bottles at client premises; click to view jars left.</p>
              </button>

            </div>

            {/* ANALYTICS SECTION */}
            <div className="glass-panel rounded-2xl p-6 border border-marine-800 space-y-6">
              
              {/* Header with Timeframe Toggles */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-marine-800/60 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <Activity size={18} className="text-sky-400 animate-pulse-glow" />
                    Fulfillment & Financial Analytics
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">Track your supplied water volume and payment collections.</p>
                </div>
                
                {/* 3-Toggle Selector */}
                <div className="inline-flex bg-marine-950 p-1 rounded-xl border border-marine-850 self-start sm:self-center">
                  {[
                    { id: 'today', label: 'Today' },
                    { id: 'yesterday', label: 'Yesterday' },
                    { id: 'month', label: 'Last Month' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => {
                        setAnalyticsTimeframe(tab.id);
                        setHoveredPoint(null);
                        setHoveredBar(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        analyticsTimeframe === tab.id
                          ? 'bg-sky-600 text-white shadow-lg shadow-sky-950/40'
                          : 'text-slate-400 hover:text-sky-400 hover:bg-sky-600/10'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4 Analytical Summary Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                
                {/* Water Supplied */}
                <div className="bg-marine-card/30 border border-marine-800/40 rounded-xl p-4 flex flex-col justify-between">
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Water Supplied</span>
                    <Truck size={14} className="text-sky-400" />
                  </div>
                  <div className="text-xl font-extrabold text-white">{waterSupplied} <span className="text-xs font-normal text-slate-400">Jars</span></div>
                  <p className="text-[9px] text-slate-500 mt-1">Jars delivered in period</p>
                </div>

                {/* Total Orders Received */}
                <div className="bg-marine-card/30 border border-marine-800/40 rounded-xl p-4 flex flex-col justify-between">
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Orders Received</span>
                    <FileText size={14} className="text-cyan-400" />
                  </div>
                  <div className="text-xl font-extrabold text-white">{totalOrders} <span className="text-xs font-normal text-slate-400">Orders</span></div>
                  <p className="text-[9px] text-slate-500 mt-1">Orders created in period</p>
                </div>

                {/* Payments Collected */}
                <div className="bg-marine-card/30 border border-marine-800/40 rounded-xl p-4 flex flex-col justify-between">
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Collected</span>
                    <IndianRupee size={14} className="text-emerald-400" />
                  </div>
                  <div className="text-xl font-extrabold text-emerald-450">Rs. {paymentsCollected}</div>
                  <p className="text-[9px] text-slate-500 mt-1">Total payments received</p>
                </div>

                {/* Total Due */}
                <div className="bg-marine-card/30 border border-marine-800/40 rounded-xl p-4 flex flex-col justify-between">
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Total Due</span>
                    <IndianRupee size={14} className="text-amber-500" />
                  </div>
                  <div className="text-xl font-extrabold ">Rs. {getTotalOutstandingBalance(customers)}</div>
                  <p className="text-[9px] text-slate-500 mt-1">Pending from customers</p>
                </div>
              </div>

              {/* Chart Render Block */}
              <div className="bg-marine-950/40 border border-marine-850/50 rounded-2xl p-4 md:p-6 min-h-[280px]">
                {analyticsTimeframe === 'month' ? (
                  // DUAL-LINE TREND CHART
                  (() => {
                    const maxSupplied = Math.max(...trendData.map(d => d.supplied), 5);
                    const maxPayments = Math.max(...trendData.map(d => d.payments), 100);

                    const padL = 55;
                    const padR = 55;
                    const padT = 20;
                    const padB = 40;
                    const w = 700;
                    const h = 220;
                    const gW = w - padL - padR;
                    const gH = h - padT - padB;

                    // Compute points
                    const pointsSupplied = trendData.map((d, i) => {
                      const x = padL + (i / 29) * gW;
                      const sVal = Number(d.supplied) || 0;
                      const y = padT + gH - (maxSupplied > 0 ? (sVal / maxSupplied) * gH : 0);
                      return { x, y, data: d };
                    });

                    const pointsPayments = trendData.map((d, i) => {
                      const x = padL + (i / 29) * gW;
                      const pVal = Number(d.payments) || 0;
                      const y = padT + gH - (maxPayments > 0 ? (pVal / maxPayments) * gH : 0);
                      return { x, y, data: d };
                    });

                    // Build path strings
                    const lineSuppliedPath = pointsSupplied.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                    const areaSuppliedPath = `${lineSuppliedPath} L ${pointsSupplied[29].x} ${padT + gH} L ${pointsSupplied[0].x} ${padT + gH} Z`;

                    const linePaymentsPath = pointsPayments.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                    const areaPaymentsPath = `${linePaymentsPath} L ${pointsPayments[29].x} ${padT + gH} L ${pointsPayments[0].x} ${padT + gH} Z`;

                    return (
                      <div className="space-y-4">
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-bold text-white uppercase tracking-wider font-mono text-[10px]">30-Day Trend Overview</span>
                          <div className="flex items-center gap-4 text-[10px]">
                            <span className="flex items-center gap-1.5 font-medium text-sky-400">
                              <span className="w-2.5 h-2.5 rounded bg-sky-500 inline-block" />
                              Water Supplied (Jars)
                            </span>
                            <span className="flex items-center gap-1.5 font-medium text-emerald-450">
                              <span className="w-2.5 h-2.5 rounded bg-emerald-500 inline-block" />
                              Payments Collected (Rs)
                            </span>
                          </div>
                        </div>

                        {/* Interactive SVG */}
                        <div className="relative">
                          <svg viewBox={`0 0 ${w} ${h}`} className="w-full overflow-visible">
                            <defs>
                              <linearGradient id="glowSupplied" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.25" />
                                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.0" />
                              </linearGradient>
                              <linearGradient id="glowPayments" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                                <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                              </linearGradient>
                            </defs>

                            {/* Horizontal Gridlines (4 lines) */}
                            {[0, 0.33, 0.67, 1].map((pct, idx) => {
                              const y = padT + gH * pct;
                              const valS = Math.round(maxSupplied * (1 - pct));
                              const valP = Math.round(maxPayments * (1 - pct));
                              return (
                                <g key={idx} className="opacity-45">
                                  <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#334155" strokeDasharray="3 3" />
                                  {/* Left axis (Water) */}
                                  <text x={padL - 10} y={y + 4} textAnchor="end" fill="#94a3b8" className="text-[9px] font-mono font-medium">{valS}</text>
                                  {/* Right axis (Payments) */}
                                  <text x={w - padR + 10} y={y + 4} textAnchor="start" fill="#94a3b8" className="text-[9px] font-mono font-medium">Rs.{valP}</text>
                                </g>
                              );
                            })}

                            {/* Vertical X-axis ticks (Weekly) */}
                            {trendData.filter((_, idx) => [0, 6, 12, 18, 24, 29].includes(idx)).map((d, idx) => {
                              const i = trendData.indexOf(d);
                              const x = padL + (i / 29) * gW;
                              return (
                                <g key={idx} className="opacity-45">
                                  <line x1={x} y1={padT} x2={x} y2={padT + gH} stroke="#1e293b" />
                                  <text x={x} y={padT + gH + 18} textAnchor="middle" fill="#64748b" className="text-[8px] font-mono font-semibold">{d.label}</text>
                                </g>
                              );
                            })}


                            {/* Gradient Area under curves */}
                            <path d={areaSuppliedPath} fill="url(#glowSupplied)" />
                            <path d={areaPaymentsPath} fill="url(#glowPayments)" />

                            {/* Trend Line Paths */}
                            <path d={lineSuppliedPath} fill="none" stroke="#0ea5e9" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                            <path d={linePaymentsPath} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

                            {/* Hoverable Interactive Circles */}
                            {pointsSupplied.map((p, i) => (
                              <g key={i} className="cursor-pointer">
                                {/* Invisible larger hover target */}
                                <circle
                                  cx={p.x}
                                  cy={p.y}
                                  r="10"
                                  fill="transparent"
                                  onMouseEnter={() => {
                                    setHoveredPoint({
                                      x: p.x,
                                      yS: p.y,
                                      yP: pointsPayments[i].y,
                                      label: p.data.label,
                                      supplied: p.data.supplied,
                                      payments: pointsPayments[i].data.payments
                                    });
                                  }}
                                  onMouseLeave={() => setHoveredPoint(null)}
                                />
                                {/* Visible line dots (only on hover or selected index) */}
                                {(hoveredPoint && hoveredPoint.label === p.data.label) && (
                                  <>
                                    <circle cx={p.x} cy={p.y} r="5" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.5" />
                                    <circle cx={p.x} cy={pointsPayments[i].y} r="5" fill="#34d399" stroke="#ffffff" strokeWidth="1.5" />
                                  </>
                                )}
                              </g>
                            ))}
                          </svg>

                          {/* Hover Tooltip Overlay */}
                          {hoveredPoint && (
                            <div
                              className="absolute bg-white border border-marine-800 rounded-xl p-3 shadow-xl text-[10px] space-y-1.5 z-30 pointer-events-none"
                              style={{
                                left: `${(hoveredPoint.x / w) * 100}%`,
                                top: `${(Math.min(hoveredPoint.yS, hoveredPoint.yP) / h) * 100}%`,
                                transform: 'translate(-50%, -115%)'
                              }}
                            >
                              <div className="font-bold text-slate-800 font-mono pb-1 border-b border-marine-800/80">{hoveredPoint.label}</div>
                              <div className="flex justify-between gap-4">
                                <span className="text-slate-500">Supplied:</span>
                                <span className="font-bold text-sky-400">{hoveredPoint.supplied} Jars</span>
                              </div>
                              <div className="flex justify-between gap-4">
                                <span className="text-slate-500">Collected:</span>
                                <span className="font-bold text-emerald-400">Rs. {hoveredPoint.payments}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  // TODAY/YESTERDAY BREAKDOWN BAR CHARTS
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    
                    {/* Left: Delivery Slots Bar Chart */}
                    <div className="space-y-4">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-white uppercase tracking-wider font-mono text-[10px]">Delivery Slots Volume</span>
                        <span className="text-[10px] text-slate-400">Jars Supplied</span>
                      </div>
                      
                      {(() => {
                        const data = [
                          { label: 'Morning', val: slotBottles.Morning, color: 'bg-sky-500' },
                          { label: 'Afternoon', val: slotBottles.Afternoon, color: 'bg-cyan-500' },
                          { label: 'Evening', val: slotBottles.Evening, color: 'bg-indigo-500' },
                          { label: 'Other/Direct', val: slotBottles.Other, color: 'bg-teal-500' }
                        ];
                        const maxVal = Math.max(...data.map(d => d.val), 5);
                        
                        return (
                          <div className="space-y-4 pt-2">
                            {data.map((item, idx) => {
                              const pct = Math.round((item.val / maxVal) * 100);
                              return (
                                <div
                                  key={idx}
                                  className="space-y-1 cursor-pointer relative group"
                                >
                                  <div className="flex justify-between text-xs font-semibold">
                                    <span className="text-slate-400">{item.label}</span>
                                    <span className="text-white font-bold">{item.val} Jars</span>
                                  </div>
                                  
                                  {/* Bar container */}
                                  <div className="w-full bg-marine-950 rounded-full h-3.5 overflow-hidden border border-marine-900 shadow-inner relative">
                                    <div
                                      className={`h-full rounded-full transition-all duration-700 ${item.color}`}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>

                                  {/* Tooltip on bar hover */}
                                  <div className="absolute -top-6 right-0 bg-white border border-marine-800 text-slate-700 text-[9px] font-mono px-2 py-0.5 rounded shadow-md z-10 font-bold pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                                    {pct}% of maximum slot volume
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Right: Payment Collections Breakdown */}
                    <div className="space-y-4">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-white uppercase tracking-wider font-mono text-[10px]">Payment Channels Collection</span>
                        <span className="text-[10px] text-slate-400">Total Collected</span>
                      </div>

                      {(() => {
                        const total = payMethods.Cash + payMethods.Online + payMethods.Other;
                        const cashPct = total > 0 ? Math.round((payMethods.Cash / total) * 100) : 0;
                        const onlinePct = total > 0 ? Math.round((payMethods.Online / total) * 100) : 0;
                        const otherPct = total > 0 ? Math.round((payMethods.Other / total) * 100) : 0;

                        return (
                          <div className="space-y-6 pt-4 flex flex-col justify-center h-full min-h-[160px]">
                            {total > 0 ? (
                              <div className="space-y-4">
                                {/* Segmented Progress Bar */}
                                <div className="w-full h-5 rounded-full overflow-hidden border border-marine-900 bg-marine-950 flex shadow-inner">
                                  {payMethods.Cash > 0 && <div className="bg-amber-500 h-full transition-all" style={{ width: `${cashPct}%` }} title={`Cash: ${cashPct}%`} />}
                                  {payMethods.Online > 0 && <div className="bg-emerald-500 h-full transition-all" style={{ width: `${onlinePct}%` }} title={`Online: ${onlinePct}%`} />}
                                  {payMethods.Other > 0 && <div className="bg-slate-500 h-full transition-all" style={{ width: `${otherPct}%` }} title={`Other: ${otherPct}%`} />}
                                </div>

                                {/* Legend and Stats */}
                                <div className="grid grid-cols-3 gap-2 pt-2">
                                  <div className="flex flex-col items-center p-2 bg-marine-card/20 border border-marine-850/40 rounded-xl">
                                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                                      <span className="w-2 h-2 rounded bg-amber-500 inline-block" />
                                      Cash
                                    </span>
                                    <span className="text-xs font-extrabold text-white">Rs. {payMethods.Cash}</span>
                                    <span className="text-[8px] text-slate-500">{cashPct}%</span>
                                  </div>
                                  
                                  <div className="flex flex-col items-center p-2 bg-marine-card/20 border border-marine-850/40 rounded-xl">
                                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                                      <span className="w-2 h-2 rounded bg-emerald-500 inline-block" />
                                      Online
                                    </span>
                                    <span className="text-xs font-extrabold text-emerald-400">Rs. {payMethods.Online}</span>
                                    <span className="text-[8px] text-slate-500">{onlinePct}%</span>
                                  </div>

                                  <div className="flex flex-col items-center p-2 bg-marine-card/20 border border-marine-850/40 rounded-xl">
                                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                                      <span className="w-2 h-2 rounded bg-slate-500 inline-block" />
                                      Other
                                    </span>
                                    <span className="text-xs font-extrabold text-white">Rs. {payMethods.Other}</span>
                                    <span className="text-[8px] text-slate-500">{otherPct}%</span>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="text-center py-8 text-slate-500 text-sm italic bg-marine-card/10 border border-marine-800 rounded-2xl">
                                No payment transaction collections recorded for this timeframe.
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {pendingRequestsSection}
          </section>
        )}

        {/* SUBSCRIPTION TAB */}
        {activeTab === 'subscription' && (
          <section className="space-y-6 animate-tab-transition">
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-white">Subscription Management</h1>
              <p className="text-xs md:text-sm text-slate-400 mt-1">Monitor your subscription status, limits, and upgrade or renew packages.</p>
            </div>

            {/* Subscription Status Card */}
            <div className="glass-panel rounded-2xl p-6 border border-marine-800 max-w-md">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">Current Subscription Status</span>
                <Calendar size={18} className="text-sky-400" />
              </div>
              {subStatus?.active ? (
                <div className="space-y-2">
                  <div className="text-xl font-bold text-white">{subStatus.subscription.planId?.name}</div>
                  <div className="text-xs text-slate-400">
                    Expires:{' '}
                    <span className="text-white font-medium">
                      {new Date(subStatus.subscription.endDate).toLocaleDateString()}
                    </span>
                  </div>
                  
                  {/* Progress Bar Customer Limit */}
                  <div className="pt-2">
                    <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                      <span>Customer Limit usage</span>
                      <span className="font-bold text-white">
                        {subStatus.customerCount} / {subStatus.userLimit}
                      </span>
                    </div>
                    <div className="w-full bg-marine-950 rounded-full h-2 overflow-hidden border border-marine-800">
                      <div
                        className="bg-sky-500 h-2 rounded-full transition-all"
                        style={{ width: `${Math.min(100, (subStatus.customerCount / subStatus.userLimit) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-amber-400 text-sm font-semibold">No Active Subscription. Purchase a plan below to unlock your dashboard.</div>
              )}
            </div>

            {/* Available Packages */}
            <div className="space-y-4 pt-4">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Calendar size={18} className="text-sky-400" />
                Available Packages & Plans
              </h2>
              <p className="text-xs text-slate-400">Select a subscription plan to activate or renew your distributor panel. Payments are processed securely via Razorpay.</p>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {availablePlans
                  .filter((plan) => plan.price !== 0 && !(plan.name && plan.name.toLowerCase().includes('free')))
                  .map((plan) => {
                    const isCurrent = subStatus?.active && subStatus.subscription?.planId?._id === plan._id;
                    return (
                      <div key={plan._id} className={`glass-panel rounded-2xl p-5 border flex flex-col justify-between transition-all ${
                        isCurrent ? 'border-sky-500 bg-sky-950/10' : 'border-marine-800'
                      }`}>
                        <div>
                          <div className="flex justify-between items-start mb-2">
                            <h3 className="font-bold text-white text-base">{plan.name}</h3>
                            {isCurrent && (
                              <span className="px-2 py-0.5 bg-sky-500/20 text-sky-400 text-[9px] font-bold rounded-full uppercase tracking-wider">Current</span>
                            )}
                          </div>
                          <span className="text-[10px] text-sky-400 font-bold uppercase tracking-wider font-mono">{plan.duration}</span>
                          
                          <div className="my-3">
                            <span className="font-extrabold text-white text-2xl font-mono">Rs. {plan.price}</span>
                          </div>

                          <div className="border-t border-marine-850/50 pt-3 text-xs text-slate-400 space-y-1">
                            <div className="flex justify-between">
                              <span>Client Headcount:</span>
                              <span className="font-semibold text-white">{plan.userLimit} Customers</span>
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => handleSubscribePlan(plan)}
                          disabled={loading}
                          className="w-full mt-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isCurrent ? 'Renew / Extend Plan' : 'Purchase Plan'}
                        </button>
                      </div>
                    );
                  })}
                {availablePlans.filter((plan) => plan.price !== 0 && !(plan.name && plan.name.toLowerCase().includes('free'))).length === 0 && (
                  <div className="col-span-3 text-center py-6 text-slate-500 bg-marine-card/10 border border-marine-800 rounded-2xl">
                    No paid subscription plans configured by Admin.
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* PRODUCTS TAB */}
        {activeTab === 'products' && (
          <section className="space-y-6 animate-tab-transition">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
              <div>
                <h1 className="text-xl md:text-2xl font-bold text-white flex items-center gap-2.5">
                  <Package className="text-sky-400" size={24} />
                  Product Catalog
                </h1>
                <p className="text-xs md:text-sm text-slate-400 mt-1">Manage selling prices, descriptions, bottle packaging sizes, and product listings.</p>
              </div>
              <button
                onClick={() => {
                  setError('');
                  setSuccess('');
                  setEditingProduct(null);
                  setProdName('');
                  setProdPrice('');
                  setProdPurchasePrice('');
                  setProdIsReturnable(true);
                  setProdSecurityDeposit('');
                  setProdDesc('');
                  setProdQty('');
                  setIsStockUpdateOnly(false);
                  setShowProductModal(true);
                }}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-sm font-semibold cursor-pointer transition-colors self-start sm:self-center shadow-md shadow-sky-950/30"
              >
                <Plus size={16} />
                Add New Product
              </button>
            </div>

            <div className="glass-panel rounded-2xl border border-marine-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-marine-800 bg-marine-card text-xs font-bold uppercase tracking-wider text-slate-400">
                      <th className="p-4">Product Name</th>
                      <th className="p-4">Container Type</th>
                      <th className="p-4">Size / Volume</th>
                      <th className="p-4">Purchase Cost</th>
                      <th className="p-4">Selling Price</th>
                      <th className="p-4">Unit Margin</th>
                      <th className="p-4">Catalog Status</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-marine-800/40 text-sm">
                    {products.map((prod) => (
                      <tr key={prod._id} className="hover:bg-marine-card/30 transition-colors">
                        <td className="p-4">
                          <div className="font-semibold text-white">{prod.name}</div>
                          <div className="mt-0.5 max-w-xs truncate text-xs text-slate-400" title={prod.description}>
                            {prod.description || 'No description'}
                          </div>
                          {(() => {
                            const customCount = (customers || []).filter((c) =>
                              (c.customPrices || []).some((cp) =>
                                (cp.productId?._id ? cp.productId._id.toString() : (cp.productId ? cp.productId.toString() : '')) === prod._id.toString()
                              )
                            ).length;
                            if (customCount > 0) {
                              return (
                                <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                  <Tag size={10} />
                                  {customCount} special customer rate{customCount > 1 ? 's' : ''}
                                </span>
                              );
                            }
                            return null;
                          })()}
                        </td>
                        <td className="p-4">
                          {prod.isReturnable !== false ? (
                            <div>
                              <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20">
                                Returnable Jar
                              </span>
                              {Number(prod.securityDeposit || 0) > 0 && (
                                <div className="text-[10px] text-amber-400 mt-0.5">Deposit: Rs. {prod.securityDeposit}</div>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-slate-500/10 text-slate-400 border border-slate-500/20">
                              Consumable / Normal
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-slate-300 font-medium">{prod.quantity || 'Standard'}</td>
                        <td className="p-4 text-amber-400 font-medium">Rs. {prod.purchasePrice || 0}</td>
                        <td className="p-4 font-bold text-emerald-400">Rs. {prod.price}</td>
                        <td className="p-4">
                          <span className="font-semibold text-red-400">
                            Rs. {(Number(prod.price || 0) - Number(prod.purchasePrice || 0)).toFixed(0)}
                          </span>
                          <span className="ml-1 text-xs text-red-300/80">
                            ({prod.price > 0 ? (((Number(prod.price) - Number(prod.purchasePrice || 0)) / Number(prod.price)) * 100).toFixed(0) : 0}%)
                          </span>
                        </td>
                        <td className="p-4">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            prod.isActive ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-slate-500/10 text-slate-400 border border-slate-500/20'
                          }`}>
                            {prod.isActive ? 'Active Catalog' : 'Hidden'}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => handleOpenProductCustomPriceModal(prod)}
                              className="rounded border border-amber-500/20 bg-amber-600/10 px-3 py-1 text-xs font-bold text-amber-400 transition-all hover:border-amber-500 hover:bg-amber-600 hover:text-white cursor-pointer"
                              title="Set custom selling price for a specific customer"
                            >
                              Custom Price
                            </button>
                            <button
                              onClick={() => {
                                setEditingProduct(prod);
                                setProdName(prod.name);
                                setProdPrice(prod.price);
                                setProdPurchasePrice(prod.purchasePrice !== undefined ? prod.purchasePrice : '');
                                setProdIsReturnable(prod.isReturnable !== false);
                                setProdSecurityDeposit(prod.securityDeposit !== undefined ? prod.securityDeposit : '');
                                setProdDesc(prod.description || '');
                                setProdQty(prod.quantity || '');
                                setProdStock(prod.stock || '');
                                setIsStockUpdateOnly(false);
                                setShowProductModal(true);
                              }}
                              className="rounded border border-sky-500/20 bg-sky-600/10 px-3 py-1 text-xs font-bold text-sky-400 transition-all hover:border-sky-500 hover:bg-sky-600 hover:text-white"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDeleteProduct(prod._id)}
                              className="rounded border border-rose-500/20 bg-rose-600/10 px-3 py-1 text-xs font-bold text-rose-400 transition-all hover:border-rose-500 hover:bg-rose-600 hover:text-white"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {products.length === 0 && (
                      <tr>
                        <td colSpan="8" className="p-8 text-center text-sm text-slate-500">
                          No products added yet. Click Add New Product to start.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* INVENTORY TAB */}
        {activeTab === 'inventory' && (
          <section className="space-y-6 animate-tab-transition">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
              <div>
                <h1 className="text-xl md:text-2xl font-bold text-white flex items-center gap-2.5">
                  <Boxes className="text-sky-400" size={24} />
                  Stock &amp; Inventory Management
                </h1>
                <p className="text-xs md:text-sm text-slate-400 mt-1">Live tracking of available stock, in-delivery units, and warehouse inventory health.</p>
              </div>
              <button
                onClick={() => {
                  setError('');
                  setSuccess('');
                  setPurchaseProdId(products[0]?._id || '');
                  setPurchaseQty('');
                  setPurchaseSupplier('');
                  setPurchaseUnitCost('');
                  setPurchaseTotalAmount('');
                  setPurchaseAmountPaid('');
                  setPurchaseInvoice('');
                  setPurchaseNotes('');
                  setPurchaseDate(new Date().toISOString().split('T')[0]);
                  setShowPurchaseModal(true);
                }}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-semibold cursor-pointer transition-colors self-start sm:self-center shadow-md shadow-emerald-950/30"
              >
                <Plus size={16} />
                + Restock / Purchase Stock
              </button>
            </div>

            {/* Inventory KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="glass-panel p-4 rounded-2xl border border-marine-800">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Available Stock</span>
                <span className="text-2xl font-extrabold text-white mt-1 block">
                  {products.reduce((sum, p) => sum + Number(p.stock || 0), 0)} <span className="text-xs font-normal text-slate-400">units</span>
                </span>
                <span className="text-[11px] text-emerald-400 mt-1 block">Ready for customer orders</span>
              </div>
              <div className="glass-panel p-4 rounded-2xl border border-marine-800">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">In Delivery</span>
                <span className="text-2xl font-extrabold text-amber-300 mt-1 block">
                  {products.reduce((sum, p) => sum + Number(p.pendingDeliveryStock || 0), 0)} <span className="text-xs font-normal text-slate-400">units</span>
                </span>
                <span className="text-[11px] text-amber-400/80 mt-1 block">On delivery trucks</span>
              </div>
              <div className="glass-panel p-4 rounded-2xl border border-marine-800">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Total Physical Jars</span>
                <span className="text-2xl font-extrabold text-sky-400 mt-1 block">
                  {products.reduce((sum, p) => sum + Number(p.stock || 0) + Number(p.pendingDeliveryStock || 0), 0)} <span className="text-xs font-normal text-slate-400">total</span>
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block">Available + In Transit</span>
              </div>
              <div className="glass-panel p-4 rounded-2xl border border-marine-800">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Low / Out of Stock</span>
                <span className="text-2xl font-extrabold text-rose-400 mt-1 block">
                  {products.filter((p) => Number(p.stock || 0) < 5).length} <span className="text-xs font-normal text-slate-400">products</span>
                </span>
                <span className="text-[11px] text-rose-400/80 mt-1 block">Needs restocking</span>
              </div>
            </div>

            <div className="glass-panel rounded-2xl border border-marine-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-marine-800 bg-marine-card text-xs font-bold uppercase tracking-wider text-slate-400">
                      <th className="p-4">Product</th>
                      <th className="p-4">Package / Size</th>
                      <th className="p-4">Available Stock</th>
                      <th className="p-4">Pending Delivery</th>
                      <th className="p-4">Total Physical</th>
                      <th className="p-4">Health Status</th>
                      <th className="p-4 text-right">Quick Restock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-marine-800/40 text-sm">
                    {products.map((prod) => {
                      const availStock = Number(prod.stock || 0);
                      const pendingStock = Number(prod.pendingDeliveryStock || 0);
                      const totalPhysical = availStock + pendingStock;
                      const stockStatus = getStockStatus(availStock);

                      return (
                        <tr key={prod._id} className="hover:bg-marine-card/30 transition-colors">
                          <td className="p-4 font-semibold text-white">{prod.name}</td>
                          <td className="p-4 text-slate-300">{prod.quantity || 'Standard'}</td>
                          <td className="p-4 font-bold text-emerald-400">{availStock} units</td>
                          <td className="p-4 font-bold text-amber-300">{pendingStock} units</td>
                          <td className="p-4 font-extrabold text-white">{totalPhysical} units</td>
                          <td className="p-4">
                            <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${stockStatus.className}`}>
                              {stockStatus.label}
                            </span>
                          </td>
                          <td className="p-4 text-right">
                            <button
                              onClick={() => {
                                setPurchaseProdId(prod._id);
                                setPurchaseQty('');
                                setPurchaseSupplier('');
                                setPurchaseUnitCost('');
                                setPurchaseTotalAmount('');
                                setPurchaseAmountPaid('');
                                setPurchaseInvoice('');
                                setPurchaseNotes('');
                                setPurchaseDate(new Date().toISOString().split('T')[0]);
                                setShowPurchaseModal(true);
                              }}
                              className="rounded border border-emerald-500/20 bg-emerald-600/10 px-3 py-1.5 text-xs font-bold text-emerald-400 transition-all hover:border-emerald-500 hover:bg-emerald-600 hover:text-white cursor-pointer"
                            >
                              + Restock Stock
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {products.length === 0 && (
                      <tr>
                        <td colSpan="7" className="p-8 text-center text-sm text-slate-500">
                          No products found. Please add products first.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* PURCHASES TAB */}
        {activeTab === 'purchases' && (() => {
          const thirtyDaysCutoff = Date.now() - (30 * 24 * 60 * 60 * 1000);
          const recentPurchases = purchases.filter((pur) => {
            const dt = new Date(pur.purchaseDate || pur.createdAt).getTime();
            return Number.isFinite(dt) && dt >= thirtyDaysCutoff;
          });
          const purchasesPageSize = 10;
          const totalPurchasePages = Math.max(1, Math.ceil(recentPurchases.length / purchasesPageSize));
          const currentPurchasePage = Math.min(purchasePage, totalPurchasePages);
          const paginatedPurchases = recentPurchases.slice(
            (currentPurchasePage - 1) * purchasesPageSize,
            currentPurchasePage * purchasesPageSize
          );
          return (
          <section className="space-y-6 animate-tab-transition">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
              <div>
                <h1 className="text-xl md:text-2xl font-bold text-white flex items-center gap-2.5">
                  <ShoppingBag className="text-sky-400" size={24} />
                  Purchases &amp; Stock Inward
                </h1>
                <p className="text-xs md:text-sm text-slate-400 mt-1">Record supplier purchase bills, inward shipment batches, and track procurement spending.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => setShowPurchaseReportModal(true)}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-marine-card hover:bg-marine-800 border border-sky-500/30 text-sky-300 rounded-lg text-sm font-semibold cursor-pointer transition-colors"
                >
                  <FileText size={16} />
                  Stock &amp; Purchase Report
                </button>
                <button
                  onClick={() => {
                    setError('');
                    setSuccess('');
                    setPurchaseProdId(products[0]?._id || '');
                    setPurchaseQty('');
                    setPurchaseSupplier('');
                    setPurchaseUnitCost('');
                    setPurchaseTotalAmount('');
                    setPurchaseInvoice('');
                    setPurchaseNotes('');
                    setPurchaseDate(new Date().toISOString().split('T')[0]);
                    setShowPurchaseModal(true);
                  }}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-sm font-semibold cursor-pointer transition-colors shadow-md shadow-sky-950/30"
                >
                  <Plus size={16} />
                  + Record New Purchase
                </button>
              </div>
            </div>

            {/* Purchases Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="glass-panel p-4 rounded-2xl border border-marine-800">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Total Procurement Spend</span>
                <span className="text-2xl font-extrabold text-white mt-1 block">
                  Rs. {recentPurchases.reduce((sum, p) => sum + Number(p.totalAmount || 0), 0).toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block">Last 30 days billing</span>
              </div>
              <div className="glass-panel p-4 rounded-2xl border border-marine-800">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Total Jars Purchased</span>
                <span className="text-2xl font-extrabold text-emerald-400 mt-1 block">
                  +{recentPurchases.reduce((sum, p) => sum + Number(p.quantity || 0), 0)} <span className="text-xs font-normal text-slate-400">units</span>
                </span>
                <span className="text-[11px] text-emerald-400/80 mt-1 block">Last 30 days inward volume</span>
              </div>
              <div className="glass-panel p-4 rounded-2xl border border-marine-800">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Purchase Bills</span>
                <span className="text-2xl font-extrabold text-sky-400 mt-1 block">
                  {recentPurchases.length} <span className="text-xs font-normal text-slate-400">invoices</span>
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block">Last 30 days purchase records</span>
              </div>
            </div>

            <div className="glass-panel rounded-2xl border border-marine-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-marine-800 bg-marine-card text-xs font-bold uppercase tracking-wider text-slate-400">
                      <th className="p-4">Date</th>
                      <th className="p-4">Invoice #</th>
                      <th className="p-4">Product</th>
                      <th className="p-4">Qty Received</th>
                      <th className="p-4">Supplier / Source</th>
                      <th className="p-4">Unit Cost</th>
                      <th className="p-4">Total Amount</th>
                      <th className="p-4">Amount Paid</th>
                      <th className="p-4">Balance Amount</th>
                      <th className="p-4">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-marine-800/40 text-sm">
                    {paginatedPurchases.map((pur) => (
                      <tr
                        key={pur._id}
                        onClick={() => setSelectedPurchaseBill(pur)}
                        title="Click to view purchase bill"
                        className="hover:bg-marine-card/40 transition-colors cursor-pointer group"
                      >
                        <td className="p-4 text-slate-300 font-mono text-xs">
                          {pur.purchaseDate ? new Date(pur.purchaseDate).toLocaleDateString('en-IN') : 'N/A'}
                        </td>
                        <td className="p-4 font-mono font-semibold text-sky-400 text-xs">
                          <span className="inline-flex items-center gap-1.5 group-hover:underline">
                            <FileText size={13} className="text-sky-400/70 group-hover:text-sky-300 shrink-0" />
                            {pur.invoiceNumber || `PUR-${String(pur._id || '').slice(-6).toUpperCase()}`}
                          </span>
                        </td>
                        <td className="p-4 font-semibold text-white">{pur.productName}</td>
                        <td className="p-4 font-bold text-emerald-400">+{pur.quantity} units</td>
                        <td className="p-4 text-slate-300">{pur.supplierName || 'Self / Plant'}</td>
                        <td className="p-4 font-medium text-slate-300">Rs. {pur.unitCost || 0}</td>
                        <td className="p-4 font-bold text-white">Rs. {Number(pur.totalAmount || 0).toLocaleString('en-IN')}</td>
                        <td className="p-4 font-bold text-emerald-400">Rs. {Number(pur.amountPaid || 0).toLocaleString('en-IN')}</td>
                        <td className="p-4 font-bold text-amber-300">
                          Rs. {Number(pur.balanceAmount ?? Math.max(Number(pur.totalAmount || 0) - Number(pur.amountPaid || 0), 0)).toLocaleString('en-IN')}
                        </td>
                        <td className="p-4 text-xs text-slate-400 max-w-[150px] truncate" title={pur.notes}>
                          {pur.notes || '\u2014'}
                        </td>
                      </tr>
                    ))}
                    {recentPurchases.length === 0 && (
                      <tr>
                        <td colSpan="10" className="p-8 text-center text-sm text-slate-500">
                          No purchases recorded in the last 30 days. Click &quot;+ Record New Purchase&quot; to log inward stock.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {recentPurchases.length > purchasesPageSize && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-marine-800 px-4 py-3 text-xs">
                  <span className="text-slate-400">
                    Showing {Math.min((currentPurchasePage - 1) * purchasesPageSize + 1, recentPurchases.length)}
                    &ndash;{Math.min(currentPurchasePage * purchasesPageSize, recentPurchases.length)}
                    {' '}of {recentPurchases.length} (last 30 days)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentPurchasePage <= 1}
                      onClick={() => setPurchasePage(currentPurchasePage - 1)}
                      className="rounded border border-marine-700 px-3 py-1.5 text-slate-300 hover:bg-marine-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                    >
                      Previous
                    </button>
                    <span className="text-slate-400">
                      Page {currentPurchasePage} of {totalPurchasePages}
                    </span>
                    <button
                      type="button"
                      disabled={currentPurchasePage >= totalPurchasePages}
                      onClick={() => setPurchasePage(currentPurchasePage + 1)}
                      className="rounded border border-marine-700 px-3 py-1.5 text-slate-300 hover:bg-marine-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
          );
        })()}

        {/* SUPPLIERS TAB */}
        {activeTab === 'suppliers' && (
          <section className="space-y-6 animate-tab-transition">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
              <div>
                <h1 className="text-xl md:text-2xl font-bold text-white flex items-center gap-2.5">
                  <Building className="text-sky-400" size={24} />
                  Suppliers
                </h1>
                <p className="text-xs md:text-sm text-slate-400 mt-1">
                  Manage supplier bills and payments independently from inventory.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleOpenSupplierManagerModal}
                  className="flex items-center justify-center gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-2 text-sm font-semibold text-sky-300 transition-colors hover:bg-sky-500/20"
                >
                  <Building size={16} />
                  Manage Suppliers
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="glass-panel p-4 rounded-2xl border border-marine-800">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Suppliers</span>
                <span className="text-2xl font-extrabold text-white mt-1 block">{supplierCount}</span>
                <span className="text-[11px] text-slate-400 mt-1 block">Supplier accounts</span>
              </div>
              <div className="glass-panel p-4 rounded-2xl border border-marine-800">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Outstanding Balance</span>
                <span className="text-2xl font-extrabold text-amber-300 mt-1 block">
                  Rs. {suppliers.reduce((sum, supplier) => sum + supplier.balanceAmount, 0).toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] text-amber-400/80 mt-1 block">Remaining supplier balances</span>
              </div>
            </div>

            <div className="glass-panel rounded-2xl border border-marine-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-marine-800 bg-marine-card text-xs font-bold uppercase tracking-wider text-slate-400">
                      <th className="p-4">Supplier</th>
                      <th className="p-4">Balance Amount</th>
                      <th className="p-4">Last Transaction</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-marine-800/40 text-sm">
                    {suppliers.map((supplier) => (
                      <tr
                        key={supplier.name}
                        onClick={() => {
                          setSelectedSupplierName(supplier.name);
                          setActiveTab('supplierDetails');
                          setError('');
                          setSuccess('');
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            setSelectedSupplierName(supplier.name);
                            setActiveTab('supplierDetails');
                            setError('');
                            setSuccess('');
                          }
                        }}
                        role="button"
                        tabIndex={0}
                        title={`Open ${supplier.name} details`}
                        className="hover:bg-marine-card/30 transition-colors cursor-pointer focus:outline-none focus:bg-marine-card/40"
                      >
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
                              <Building size={16} />
                            </div>
                            <div>
                              <div className="font-semibold text-white">{supplier.name}</div>
                              {(supplier.phone || supplier.address) ? (
                                <div className="text-[11px] text-slate-400 mt-0.5 truncate max-w-[260px]">
                                  {[supplier.phone, supplier.address].filter(Boolean).join(' · ')}
                                </div>
                              ) : (
                                <div className="text-[11px] text-slate-500 mt-0.5">Click to view details &amp; ledger</div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="p-4 font-bold text-amber-300">Rs. {supplier.balanceAmount.toLocaleString('en-IN')}</td>
                        <td className="p-4 text-slate-300">
                          {supplier.lastTransactionDate
                            ? supplier.lastTransactionDate.toLocaleDateString('en-IN')
                            : 'N/A'}
                        </td>
                      </tr>
                    ))}
                    {suppliers.length === 0 && (
                      <tr>
                        <td colSpan="3" className="p-8 text-center text-sm text-slate-500">
                          No supplier transactions yet. Click "New Supplier Transaction" to add one.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* SUPPLIER DETAILS PAGE */}
        {activeTab === 'supplierDetails' && selectedSupplier && (
          <section className="space-y-6 animate-tab-transition">
            {/* Back Button + Supplier Header + Action Buttons */}
            <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4">
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('suppliers');
                    setSelectedSupplierName('');
                    setError('');
                    setSuccess('');
                  }}
                  className="p-2.5 bg-marine-card hover:bg-marine-800 border border-marine-800 rounded-xl cursor-pointer transition-colors shrink-0"
                  title="Back to Suppliers"
                  aria-label="Back to Suppliers"
                >
                  <ArrowLeft size={18} className="text-slate-300" />
                </button>
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-xl md:text-2xl font-bold text-white flex items-center gap-2">
                      <Building size={22} className="text-sky-400" />
                      {selectedSupplier.name}
                    </h1>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                    <span>
                      Phone: <strong className="text-slate-200">{selectedSupplier.phone || 'Not set'}</strong>
                    </span>
                    <span>
                      Address: <strong className="text-slate-200">{selectedSupplier.address || 'Not set'}</strong>
                    </span>
                    <span>
                      {selectedSupplier.transactionCount} bills &middot; Last:{' '}
                      {selectedSupplier.lastTransactionDate
                        ? selectedSupplier.lastTransactionDate.toLocaleDateString('en-IN')
                        : 'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
                <button
                  type="button"
                  onClick={() => handleOpenSupplierBalancePaymentModal(selectedSupplier.name)}
                  disabled={selectedSupplier.balanceAmount <= 0}
                  className="flex items-center justify-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  <CreditCard size={16} />
                  Add Payment
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenSupplierTransactionModal(null, selectedSupplier.name)}
                  className="flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-sky-500 cursor-pointer"
                >
                  <Plus size={16} />
                  Add Transaction
                </button>
              </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="glass-panel rounded-2xl border border-marine-800 p-4">
                <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">Total Amount</span>
                <span className="mt-1 block text-2xl font-extrabold text-white">Rs. {selectedSupplier.totalAmount.toLocaleString('en-IN')}</span>
              </div>
              <div className="glass-panel rounded-2xl border border-marine-800 p-4">
                <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">Amount Paid</span>
                <span className="mt-1 block text-2xl font-extrabold text-emerald-400">Rs. {selectedSupplier.amountPaid.toLocaleString('en-IN')}</span>
              </div>
              <div className="glass-panel rounded-2xl border border-marine-800 p-4">
                <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">Balance</span>
                <span className="mt-1 block text-2xl font-extrabold text-amber-300">Rs. {selectedSupplier.balanceAmount.toLocaleString('en-IN')}</span>
              </div>
            </div>

            {/* Ledger List */}
            <div className="glass-panel rounded-2xl border border-marine-800 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-marine-800 bg-marine-card/50 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white uppercase tracking-wider">Supplier Ledger</h2>
                <span className="text-[11px] text-slate-400">
                  Showing bills and payments from the last 90 days. Balance summary includes older activity.
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                  <thead className="bg-marine-card text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <tr className="border-b border-marine-800">
                      <th className="p-3.5">Transaction Date</th>
                      <th className="p-3.5">Reference</th>
                      <th className="p-3.5">Notes</th>
                      <th className="p-3.5 text-right">Total Amount</th>
                      <th className="p-3.5 text-right">Paid</th>
                      <th className="p-3.5 text-right">Balance</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-marine-800/40">
                    {paginatedSupplierTransactions.map((transaction) => {
                      const transactionId = getSupplierTransactionId(transaction);
                      const total = Number(transaction.totalAmount || 0);
                      const paid = Number(transaction.amountPaid || 0);
                      const balance = Number(transaction.balanceAmount ?? Math.max(total - paid, 0));
                      const transactionPayments = (transaction.payments || []).filter((payment) => {
                        const paymentTime = new Date(payment.paymentDate || payment.createdAt).getTime();
                        return Number.isFinite(paymentTime) && paymentTime >= supplierLedgerCutoff;
                      });
                      return (
                        <React.Fragment key={transactionId || `${transaction.invoiceNumber}-${transaction.transactionDate}`}>
                          <tr className="hover:bg-marine-card/30">
                            <td className="p-3.5 text-slate-300">
                              {transaction.transactionDate
                                ? new Date(transaction.transactionDate).toLocaleDateString('en-IN')
                                : 'N/A'}
                            </td>
                            <td className="p-3.5 font-mono text-xs text-sky-400">
                              {transaction.invoiceNumber || `TRX-${String(transaction._id || '').slice(-6).toUpperCase()}`}
                            </td>
                            <td className="p-3.5 text-slate-300">{transaction.notes || '-'}</td>
                            <td className="p-3.5 text-right font-semibold text-white">Rs. {total.toLocaleString('en-IN')}</td>
                            <td className="p-3.5 text-right font-semibold text-emerald-400">Rs. {paid.toLocaleString('en-IN')}</td>
                            <td className="p-3.5 text-right font-semibold text-amber-300">Rs. {balance.toLocaleString('en-IN')}</td>
                            <td className="p-3.5 text-right">
                              <div className="inline-flex items-center gap-2">
                                {transactionPayments.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedSupplierTransactionId(
                                      expandedSupplierTransactionId === transactionId ? '' : transactionId
                                    )}
                                    className="rounded border border-sky-500/30 bg-sky-500/10 p-1.5 text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                                    title="Show payment history"
                                    aria-label="Show payment history"
                                  >
                                    <History size={16} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenSupplierTransactionModal(transaction)}
                                  className="rounded border border-sky-500/30 bg-sky-500/10 p-1.5 text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                                  title="Edit transaction"
                                  aria-label="Edit transaction"
                                >
                                  <Edit size={16} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSupplierTransaction(transaction)}
                                  className="rounded border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                                  title="Delete transaction"
                                  aria-label="Delete transaction"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </td>
                          </tr>
                          {expandedSupplierTransactionId === transactionId && (
                            <tr className="bg-marine-950/40">
                              <td colSpan="7" className="px-4 py-3">
                                <div className="space-y-2">
                                  {transactionPayments.map((payment) => {
                                    const amount = Number(payment.amount || 0);
                                    return (
                                      <div key={payment._id} className="flex flex-wrap justify-between gap-2 text-xs text-slate-400">
                                        <span>
                                          {payment.paymentDate
                                            ? new Date(payment.paymentDate).toLocaleDateString('en-IN')
                                            : 'N/A'}
                                          {' | '}
                                          {payment.type === 'adjustment'
                                            ? 'Adjustment'
                                            : (payment.paymentMethod || 'cash').replace('_', ' ')}
                                          {payment.notes ? ` | ${payment.notes}` : ''}
                                        </span>
                                        <span className={`font-semibold ${amount < 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                                          {amount < 0 ? '-Rs. ' : 'Rs. '}
                                          {Math.abs(amount).toLocaleString('en-IN')}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                    {selectedSupplierTransactions.length === 0 && (
                      <tr>
                        <td colSpan="7" className="p-8 text-center text-sm text-slate-500">
                          No supplier bills from the last 90 days.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {selectedSupplierTransactions.length > supplierLedgerPageSize && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-marine-800 px-4 py-3 text-xs">
                  <span className="text-slate-400">
                    Bills: {Math.min((currentSupplierLedgerPage - 1) * supplierLedgerPageSize + 1, selectedSupplierTransactions.length)}
                    &ndash;{Math.min(currentSupplierLedgerPage * supplierLedgerPageSize, selectedSupplierTransactions.length)}
                    {' '}of {selectedSupplierTransactions.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentSupplierLedgerPage <= 1}
                      onClick={() => setSupplierLedgerPage(currentSupplierLedgerPage - 1)}
                      className="rounded border border-marine-700 px-3 py-1.5 text-slate-300 hover:bg-marine-800 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <span className="text-slate-400">Page {currentSupplierLedgerPage} of {supplierLedgerPageCount}</span>
                    <button
                      type="button"
                      disabled={currentSupplierLedgerPage >= supplierLedgerPageCount}
                      onClick={() => setSupplierLedgerPage(currentSupplierLedgerPage + 1)}
                      className="rounded border border-marine-700 px-3 py-1.5 text-slate-300 hover:bg-marine-800 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
              {selectedSupplierPayments.length > 0 && (
                <section className="m-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                  <div className="mb-3">
                    <h3 className="text-sm font-bold text-emerald-300">Supplier-level payments</h3>
                    <p className="mt-1 text-[11px] text-slate-400">These payments reduce the overall supplier balance and are not allocated to individual bills.</p>
                  </div>
                  <div className="space-y-2">
                    {paginatedSupplierPayments.map((payment) => (
                      <div key={payment.id || payment._id} className="flex flex-wrap justify-between gap-2 border-t border-marine-800/60 pt-2 text-xs">
                        <span className="text-slate-400">
                          {payment.paymentDate ? new Date(payment.paymentDate).toLocaleDateString('en-IN') : 'N/A'}
                          {' | '}
                          {(payment.paymentMethod || 'cash').replace('_', ' ')}
                        </span>
                        <span className="font-semibold text-emerald-300">
                          Rs. {Number(payment.amount || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                  {selectedSupplierPayments.length > supplierLedgerPageSize && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-marine-800/60 pt-3 text-xs">
                      <span className="text-slate-400">
                        Payments: {Math.min((currentSupplierPaymentLedgerPage - 1) * supplierLedgerPageSize + 1, selectedSupplierPayments.length)}
                        &ndash;{Math.min(currentSupplierPaymentLedgerPage * supplierLedgerPageSize, selectedSupplierPayments.length)}
                        {' '}of {selectedSupplierPayments.length}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={currentSupplierPaymentLedgerPage <= 1}
                          onClick={() => setSupplierPaymentLedgerPage(currentSupplierPaymentLedgerPage - 1)}
                          className="rounded border border-marine-700 px-3 py-1.5 text-slate-300 hover:bg-marine-800 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Previous
                        </button>
                        <span className="text-slate-400">
                          Page {currentSupplierPaymentLedgerPage} of {supplierPaymentLedgerPageCount}
                        </span>
                        <button
                          type="button"
                          disabled={currentSupplierPaymentLedgerPage >= supplierPaymentLedgerPageCount}
                          onClick={() => setSupplierPaymentLedgerPage(currentSupplierPaymentLedgerPage + 1)}
                          className="rounded border border-marine-700 px-3 py-1.5 text-slate-300 hover:bg-marine-800 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>
          </section>
        )}

        {/* PROFIT & LOSS TAB */}
        {activeTab === 'profitLoss' && (
          <section className="space-y-6 animate-tab-transition">
            {/* Header & Timeframe selector */}
            <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
              <div>
                <h1 className="text-xl md:text-2xl font-bold text-white flex items-center gap-2.5">
                  <TrendingUp className="text-emerald-400" size={24} />
                  Profit &amp; Loss Analytics
                </h1>
                <p className="text-xs md:text-sm text-slate-400 mt-1">
                  Sales, product costs, supplier purchases, and operating expenses for the selected period.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start md:self-center">
                <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-marine-card border border-marine-800">
                {[
                  { key: 'today', label: 'Today' },
                  { key: 'week', label: '1 Week' },
                  { key: 'month', label: '1 Month' },
                  { key: 'year', label: '1 Year' },
                  { key: 'chosenYear', label: 'Choose Year' }
                ].map((tf) => (
                  <button
                    key={tf.key}
                    onClick={() => {
                      if (profitLossTimeframe === tf.key) {
                        fetchProfitLoss(tf.key, profitLossYear);
                      } else {
                        setProfitLossTimeframe(tf.key);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      profitLossTimeframe === tf.key
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-marine-800/60'
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
                {profitLossTimeframe === 'chosenYear' && (
                  <select
                    value={profitLossYear}
                    onChange={(event) => setProfitLossYear(Number(event.target.value))}
                    aria-label="Choose profit and loss year"
                    className="rounded-lg border border-marine-700 bg-marine-900 px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
                  >
                    {Array.from(
                      { length: currentIndiaYear - 1999 },
                      (_, index) => currentIndiaYear - index
                    ).map((year) => <option key={year} value={year}>{year}</option>)}
                  </select>
                )}
                <button
                  onClick={() => fetchProfitLoss(profitLossTimeframe)}
                  disabled={profitLossLoading}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-marine-800 transition-colors"
                  title="Refresh analytics"
                >
                  <RefreshCw size={14} className={profitLossLoading ? 'animate-spin' : ''} />
                </button>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadProfitLossPdf}
                  disabled={!profitLossData || profitLossLoading}
                  className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  title="Download Profit & Loss Report as PDF"
                >
                  <Download size={16} />
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={handleOpenExpenseModal}
                  className="flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-500 cursor-pointer"
                >
                  <Plus size={16} />
                  Expense
                </button>
              </div>
            </div>

            {profitLossError && (
              <div role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                {profitLossError}
              </div>
            )}

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Total Revenue */}
              <div className="glass-panel p-5 rounded-2xl border border-marine-800 relative overflow-hidden">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Total Sales Revenue</span>
                    <span className="text-2xl font-black text-white mt-2 block">
                      Rs. {Number(profitLossData?.summary?.totalRevenue || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                    <IndianRupee size={20} />
                  </div>
                </div>
                <div className="mt-3 text-[11px] text-slate-400 flex items-center justify-between border-t border-marine-800/60 pt-2.5">
                  <span>Delivered Orders:</span>
                  <span className="font-bold text-slate-200">{profitLossData?.summary?.totalDeliveredOrders || 0} ({profitLossData?.summary?.totalUnitsSold || 0} units)</span>
                </div>
              </div>

              {/* COGS */}
              <div className="glass-panel p-5 rounded-2xl border border-marine-800 relative overflow-hidden">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Cost of Goods (COGS)</span>
                    <span className="text-2xl font-black text-amber-400 mt-2 block">
                      Rs. {Number(profitLossData?.summary?.totalCOGS || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                    <Package size={20} />
                  </div>
                </div>
                <div className="mt-3 text-[11px] text-slate-400 flex items-center justify-between border-t border-marine-800/60 pt-2.5">
                  <span>Wholesale Product Cost</span>
                  <span className="text-amber-300 font-medium">Delivered items</span>
                </div>
              </div>

              {/* Gross Profit */}
              <div className="glass-panel p-5 rounded-2xl border border-marine-800 relative overflow-hidden">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Gross Profit</span>
                    <span className={`text-2xl font-black mt-2 block ${
                      (profitLossData?.summary?.totalGrossProfit || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}>
                      Rs. {Number(profitLossData?.summary?.totalGrossProfit || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className={`p-2.5 rounded-xl border ${
                    (profitLossData?.summary?.totalGrossProfit || 0) >= 0
                      ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                      : 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                  }`}>
                    {(profitLossData?.summary?.totalGrossProfit || 0) >= 0 ? <TrendingUp size={20} /> : <TrendingDown size={20} />}
                  </div>
                </div>
                <div className="mt-3 text-[11px] text-slate-400 flex items-center justify-between border-t border-marine-800/60 pt-2.5">
                  <span>Gross Profit:</span>
                  <span className={`font-bold ${(profitLossData?.summary?.totalGrossProfit || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    Sales âˆ’ COGS
                  </span>
                </div>
              </div>

              {/* Operating Expenses */}
              <div className="glass-panel p-5 rounded-2xl border border-marine-800 relative overflow-hidden">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Expenses</span>
                    <span className="text-2xl font-black text-rose-400 mt-2 block">
                      Rs. {Number(profitLossData?.summary?.totalExpenses || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
                    <IndianRupee size={20} />
                  </div>
                </div>
                <div className="mt-3 text-[11px] text-slate-400 border-t border-marine-800/60 pt-2.5">
                  Recorded operating expenses
                </div>
              </div>

              {/* Net Profit */}
              <div className="glass-panel p-5 rounded-2xl border border-marine-800 relative overflow-hidden">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Net Profit</span>
                    <span className={`text-2xl font-black mt-2 block ${
                      (profitLossData?.summary?.totalNetProfit || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}>
                      Rs. {Number(profitLossData?.summary?.totalNetProfit || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-400">
                    <TrendingDown size={20} />
                  </div>
                </div>
                <div className="mt-3 text-[11px] text-slate-400 border-t border-marine-800/60 pt-2.5">
                  Gross profit âˆ’ expenses
                </div>
              </div>

              {/* Total Purchases */}
              <div className="glass-panel p-5 rounded-2xl border border-marine-800 relative overflow-hidden">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Total Purchases</span>
                    <span className="text-2xl font-black text-amber-400 mt-2 block">
                      Rs. {Number(profitLossData?.summary?.totalPurchasesExpense || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                    <ShoppingBag size={20} />
                  </div>
                </div>
                <div className="mt-3 text-[11px] text-slate-400 border-t border-marine-800/60 pt-2.5">
                  Supplier stock purchases, shown separately from COGS
                </div>
              </div>

              {/* Margin */}
              <div className="glass-panel p-5 rounded-2xl border border-marine-800 relative overflow-hidden">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Gross Margin</span>
                    <span className={`text-2xl font-black mt-2 block ${
                      (profitLossData?.summary?.profitMargin || 0) >= 20 ? 'text-emerald-400' : (profitLossData?.summary?.profitMargin || 0) > 0 ? 'text-amber-400' : 'text-slate-400'
                    }`}>
                      {profitLossData?.summary?.profitMargin || 0}%
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400">
                    <Percent size={20} />
                  </div>
                </div>
                <div className="mt-3 text-[11px] text-slate-400 flex items-center justify-between border-t border-marine-800/60 pt-2.5">
                  <span>Net Margin:</span>
                  <span className="font-bold text-slate-300">{Number(profitLossData?.summary?.netProfitMargin || 0)}%</span>
                </div>
              </div>
            </div>

            {/* Operating Expense Details */}
            <div className="glass-panel rounded-2xl border border-marine-800 overflow-hidden">
              <div className="p-5 border-b border-marine-800 bg-marine-card/50">
                <h2 className="text-base font-bold text-white">Expense Details</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Showing the most recent expenses in the selected period.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-marine-800 bg-marine-card text-xs font-bold uppercase tracking-wider text-slate-400">
                      <th className="p-4">Date</th>
                      <th className="p-4">Type</th>
                      <th className="p-4">Name / Details</th>
                      <th className="p-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-marine-800/40 text-sm">
                    {(profitLossData?.expenses || []).map((expense) => (
                      <tr key={expense._id} className="hover:bg-marine-card/30 transition-colors">
                        <td className="p-4 text-slate-300 text-xs">
                          {new Date(expense.expenseDate).toLocaleDateString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </td>
                        <td className="p-4 text-rose-300">{expense.expenseType}</td>
                        <td className="p-4 font-medium text-white">{expense.name}</td>
                        <td className="p-4 text-right font-bold text-rose-300">
                          Rs. {Number(expense.amount).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                    {(!profitLossData?.expenses || profitLossData.expenses.length === 0) && (
                      <tr>
                        <td colSpan="4" className="p-8 text-center text-sm text-slate-500">
                          No expenses recorded in this period.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Product Profitability Breakdown */}
            <div className="glass-panel rounded-2xl border border-marine-800 overflow-hidden">
              <div className="p-5 border-b border-marine-800 bg-marine-card/50 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Package className="text-sky-400" size={18} />
                    Product Profitability Analysis
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">Revenue, costs, and net margins broken down by product.</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-marine-800 bg-marine-card text-xs font-bold uppercase tracking-wider text-slate-400">
                      <th className="p-4">Product Name</th>
                      <th className="p-4">Units Sold</th>
                      <th className="p-4">Sales Revenue</th>
                      <th className="p-4">Total Cost (COGS)</th>
                      <th className="p-4">Gross Profit</th>
                      <th className="p-4 text-right">Margin %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-marine-800/40 text-sm">
                    {(profitLossData?.productBreakdown || []).map((prod) => (
                      <tr key={prod.productId || prod.name} className="hover:bg-marine-card/30 transition-colors">
                        <td className="p-4 font-semibold text-white">{prod.name}</td>
                        <td className="p-4 text-slate-300 font-medium">{prod.unitsSold} units</td>
                        <td className="p-4 font-bold text-white">Rs. {Number(prod.revenue).toLocaleString('en-IN')}</td>
                        <td className="p-4 text-amber-400 font-medium">Rs. {Number(prod.cogs).toLocaleString('en-IN')}</td>
                        <td className="p-4 font-bold">
                          <span className={prod.profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                            Rs. {Number(prod.profit).toLocaleString('en-IN')}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <span className={`inline-flex px-2 py-0.5 rounded text-xs font-bold ${
                            prod.margin >= 25 ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                          }`}>
                            {prod.margin}%
                          </span>
                        </td>
                      </tr>
                    ))}
                    {(!profitLossData?.productBreakdown || profitLossData.productBreakdown.length === 0) && (
                      <tr>
                        <td colSpan="6" className="p-8 text-center text-sm text-slate-500">
                          No delivered orders in this timeframe. Profitability data will appear as orders are fulfilled.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Customer Profitability Breakdown */}
            <div className="glass-panel rounded-2xl border border-marine-800 overflow-hidden">
              <div className="p-5 border-b border-marine-800 bg-marine-card/50 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Users className="text-teal-400" size={18} />
                    Customer Profitability Breakdown
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Gross profit by customer after product costs, before operating expenses.
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-marine-800 bg-marine-card text-xs font-bold uppercase tracking-wider text-slate-400">
                      <th className="p-4">Customer</th>
                      <th className="p-4">Orders</th>
                      <th className="p-4">Units Bought</th>
                      <th className="p-4">Total Revenue</th>
                      <th className="p-4">Cost to Supply</th>
                      <th className="p-4">Gross Profit</th>
                      <th className="p-4 text-right">Margin %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-marine-800/40 text-sm">
                    {(profitLossData?.customerBreakdown || []).map((cust) => (
                      <tr key={cust.customerId} className="hover:bg-marine-card/30 transition-colors">
                        <td className="p-4">
                          <div className="font-semibold text-white">{cust.name}</div>
                          {cust.phone && <div className="text-xs text-slate-400">{cust.phone}</div>}
                        </td>
                        <td className="p-4 text-slate-300">{cust.ordersCount}</td>
                        <td className="p-4 text-slate-300 font-medium">{cust.unitsSold} units</td>
                        <td className="p-4 font-bold text-white">Rs. {Number(cust.revenue).toLocaleString('en-IN')}</td>
                        <td className="p-4 text-amber-400 font-medium">Rs. {Number(cust.cogs).toLocaleString('en-IN')}</td>
                        <td className="p-4 font-bold">
                          <span className={cust.profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                            Rs. {Number(cust.profit).toLocaleString('en-IN')}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <span className={`inline-flex px-2 py-0.5 rounded text-xs font-bold ${
                            cust.margin >= 25 ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                          }`}>
                            {cust.margin}%
                          </span>
                        </td>
                      </tr>
                    ))}
                    {(!profitLossData?.customerBreakdown || profitLossData.customerBreakdown.length === 0) && (
                      <tr>
                        <td colSpan="7" className="p-8 text-center text-sm text-slate-500">
                          No customer deliveries recorded in this period.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </section>
        )}

        {/* CUSTOMERS TAB */}
        {activeTab === 'customers' && (
          <section className="space-y-6 animate-tab-transition">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
              <div>
                <h1 className="text-xl md:text-2xl font-bold text-white">Customers</h1>
                <p className="text-xs md:text-sm text-slate-400 mt-1">Manage linked customers, outstanding bottles, balances, and download statements.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                <select
                  value={customerFilter}
                  onChange={(e) => setCustomerFilter(e.target.value)}
                  aria-label="Filter customers by payment status"
                  className="rounded-lg border border-marine-700 bg-marine-card px-3 py-2 text-sm font-semibold text-white focus:border-sky-500 focus:outline-none cursor-pointer"
                >
                  <option value="all">Filter: All</option>
                  <option value="payment_left">Payment Left</option>
                  <option value="paid_advance">Paid Advance</option>
                  <option value="nil">Nil</option>
                  <option value="jar_left">Jar Left</option>
                </select>
                <button
                  onClick={handleOpenPaymentModal}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-semibold cursor-pointer transition-colors"
                >
                  <IndianRupee size={16} />
                  Pay
                </button>
                <button
                  onClick={() => { setError(''); setSuccess(''); setShowCustomerModal(true); }}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-sm font-semibold cursor-pointer transition-colors"
                >
                  <Plus size={16} />
                  Link Customer
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCustomersExcel}
                  disabled={customers.length === 0}
                  className="flex items-center justify-center p-2.5 border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 rounded-lg cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  aria-label="Download customers Excel"
                  title="Download all customers (Name, Number, Address) for Excel"
                >
                  <Download size={16} />
                </button>
              </div>
            </div>

            <div className="glass-panel rounded-2xl border border-marine-800">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[800px]">
                  <thead>
                    <tr className="bg-marine-card border-b border-marine-800 text-slate-400 text-xs font-bold uppercase tracking-wider">
                      <th className="p-4">Customer</th>
                      <th className="p-4">Delivery Address</th>
                      <th className="p-4 text-rose-400">Payments Left</th>
                      <th className="p-4 text-teal-400">Bottles Pending</th>
                      <th className="p-4 text-right">Statement</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-marine-800/40 text-sm">
                    {(() => {
                      const filteredCustomers = customers.filter((cust) => {
                        const bal = Number(cust.balance || 0);
                        const jars = Number(cust.bottlesOutstanding || 0);
                        if (customerFilter === 'payment_left') return bal > 0;
                        if (customerFilter === 'paid_advance') return bal < 0;
                        if (customerFilter === 'nil') return bal === 0;
                        if (customerFilter === 'jar_left') return jars > 0;
                        return true;
                      });
                      if (filteredCustomers.length === 0) {
                        return (
                          <tr>
                            <td colSpan="6" className="p-8 text-center text-slate-500">
                              {customers.length === 0
                                ? 'No customer accounts connected to your supply.'
                                : 'No customers match the selected filter.'}
                            </td>
                          </tr>
                        );
                      }
                      return filteredCustomers.map((cust) => (
                      <tr key={cust.relationId} className="hover:bg-marine-card/30 transition-colors">
                        <td className="p-4">
                          <div className="font-semibold text-white">{cust.name}</div>
                          <div className="text-xs text-slate-400 mt-0.5">{cust.phone}</div>
                          {cust.customPrices && cust.customPrices.length > 0 && (
                            <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                              <Tag size={10} />
                              {cust.customPrices.length} custom rate{cust.customPrices.length > 1 ? 's' : ''}
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-slate-300 max-w-[200px] truncate" title={cust.address}>
                          {cust.address}
                        </td>
                        <td className="p-4 font-bold text-white">
                          {cust.balance > 0 ? (
                            <span className="text-rose-400">Rs. {cust.balance}</span>
                          ) : cust.balance < 0 ? (
                            <span className="text-emerald-400">Paid Adv. (Rs. {Math.abs(cust.balance)})</span>
                          ) : (
                            <span className="text-slate-500">Nil</span>
                          )}
                        </td>
                        <td className="p-4 font-bold">
                          {cust.bottlesOutstanding > 0 ? (
                            <span className="text-teal-400">{cust.bottlesOutstanding} Jars</span>
                          ) : (
                            <span className="text-slate-500">All Returned</span>
                          )}
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => handleViewRecords(cust)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600/10 hover:bg-sky-600 border border-sky-500/20 hover:border-sky-500 text-sky-400 hover:text-white text-xs font-semibold rounded cursor-pointer transition-all"
                            >
                              <Eye size={14} />
                              View Records
                            </button>
                            <button
                              onClick={() => handleDownloadPDF(cust.customerId)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-marine-card hover:bg-marine-card/80 border border-marine-800 text-xs font-semibold rounded cursor-pointer transition-colors"
                            >
                              <FileText size={14} className="text-sky-400" />
                              Statement
                            </button>
                          </div>
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => handleOpenCustomPriceModal(cust)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600/10 hover:bg-amber-600 border border-amber-500/20 hover:border-amber-500 text-amber-400 hover:text-white text-xs font-semibold rounded cursor-pointer transition-all"
                              title="Set special custom prices for this customer"
                            >
                              <Tag size={14} />
                              Rates
                            </button>
                            <button
                              onClick={() => handleOpenBalanceModal(cust)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600/10 hover:bg-sky-600 border border-sky-500/20 hover:border-sky-500 text-sky-400 hover:text-white text-xs font-semibold rounded cursor-pointer transition-all"
                              title="Correct this customer's ledger balance without recording a payment"
                            >
                              <Edit size={14} />
                              Balance
                            </button>
                            <button
                              onClick={() => handleOpenDamageModal(cust)}
                              disabled={!cust.bottlesOutstanding || cust.bottlesOutstanding <= 0}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600/10 hover:bg-rose-600 border border-rose-500/20 hover:border-rose-500 text-rose-400 hover:text-white text-xs font-semibold rounded cursor-pointer transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                              title="Report lost / broken jar with penalty"
                            >
                              <AlertTriangle size={14} />
                              Damage
                            </button>
                          </div>
                        </td>
                      </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* CUSTOMER RECORDS VIEW */}
        {activeTab === 'customerRecords' && selectedCustForRecords && (
          <section className="space-y-6 animate-tab-transition">
            {/* Back Button + Header */}
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => { setActiveTab('customers'); setSelectedCustForRecords(null); setError(''); setSuccess(''); }}
                  className="p-2 bg-marine-card hover:bg-marine-card/80 border border-marine-800 rounded-lg cursor-pointer transition-colors"
                  title="Back to Customer Tracker"
                >
                  <ArrowLeft size={18} className="text-slate-400" />
                </button>
                <div>
                  <h1 className="text-xl md:text-2xl font-bold text-white">{selectedCustForRecords.name}</h1>
                  <p className="text-xs md:text-sm text-slate-400 mt-0.5">{selectedCustForRecords.phone} {selectedCustForRecords.address ? `â€¢ ${selectedCustForRecords.address}` : ''}</p>
                </div>
              </div>
              <button
                onClick={() => handleDownloadPDF(selectedCustForRecords.customerId)}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-sm font-semibold cursor-pointer transition-colors self-start sm:self-center"
              >
                <Download size={16} />
                Download Statement
              </button>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="glass-panel rounded-2xl p-5 border border-marine-800">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Total Due Amount</span>
                  <IndianRupee size={16} className="text-rose-400" />
                </div>
                <div className="text-2xl font-extrabold">
                  {selectedCustForRecords.balance > 0 ? (
                    <span className="text-rose-400">Rs. {selectedCustForRecords.balance}</span>
                  ) : selectedCustForRecords.balance < 0 ? (
                    <span className="text-emerald-400">Advance Rs. {Math.abs(selectedCustForRecords.balance)}</span>
                  ) : (
                    <span className="text-slate-500">Nil</span>
                  )}
                </div>
                <p className="text-[10px] text-slate-500 mt-1">Outstanding payment balance</p>
              </div>
              <div className="glass-panel rounded-2xl p-5 border border-marine-800">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Bottles to Return</span>
                  <Truck size={16} className="text-teal-400" />
                </div>
                <div className="text-2xl font-extrabold">
                  {selectedCustForRecords.bottlesOutstanding > 0 ? (
                    <span className="text-teal-400">{selectedCustForRecords.bottlesOutstanding} Jars</span>
                  ) : (
                    <span className="text-slate-500">All Returned</span>
                  )}
                </div>
                <p className="text-[10px] text-slate-500 mt-1">Empty bottles pending return</p>
              </div>
            </div>

            {/* Subtabs: All Orders / All Payments */}
            <div className="glass-panel rounded-2xl border border-marine-800 overflow-hidden">
              <div className="flex border-b border-marine-800">
                <button
                  onClick={() => setRecordsSubTab('orders')}
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold transition-all cursor-pointer ${
                    recordsSubTab === 'orders'
                      ? 'bg-sky-500/20 hover:bg-sky-500/30 text-sky-400 border-b-2 border-sky-500'
                      : 'text-slate-400 hover:text-sky-300 hover:bg-sky-500/10'
                  }`}
                >
                  <Package size={16} />
                  All Orders
                  <span className="text-[10px] bg-marine-card px-1.5 py-0.5 rounded-full font-mono">
                    {orders.filter(o => o.customerId?._id === selectedCustForRecords.customerId || o.customerId === selectedCustForRecords.customerId).length}
                  </span>
                </button>
                <button
                  onClick={() => setRecordsSubTab('payments')}
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold transition-all cursor-pointer ${
                    recordsSubTab === 'payments'
                      ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border-b-2 border-emerald-500'
                      : 'text-slate-400 hover:text-emerald-300 hover:bg-emerald-500/10'
                  }`}
                >
                  <IndianRupee size={16} />
                  All Payments
                  <span className="text-[10px] bg-marine-card px-1.5 py-0.5 rounded-full font-mono">
                    {payments.filter(p => p.customerId?._id === selectedCustForRecords.customerId || p.customerId === selectedCustForRecords.customerId).length}
                  </span>
                </button>
              </div>

              {/* Orders Sub-tab Content */}
              {recordsSubTab === 'orders' && (() => {
                const filteredOrders = orders.filter(o => o.customerId?._id === selectedCustForRecords.customerId || o.customerId === selectedCustForRecords.customerId);
                const totalPages = Math.ceil(filteredOrders.length / recordsPerPage) || 1;
                const currentData = filteredOrders.slice((recordsOrderPage - 1) * recordsPerPage, recordsOrderPage * recordsPerPage);

                return (
                  <div className="flex flex-col">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[650px]">
                        <thead>
                          <tr className="bg-marine-card/50 text-slate-400 text-xs font-bold uppercase tracking-wider">
                            <th className="p-3.5">Date / Slot</th>
                            <th className="p-3.5">Products (Qty)</th>
                            <th className="p-3.5">Bottles Log</th>
                            <th className="p-3.5">Cost (Rs)</th>
                            <th className="p-3.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-marine-800/40 text-sm">
                          {currentData.map((ord) => (
                            <tr key={ord._id} className="hover:bg-marine-card/20 transition-colors">
                              <td className="p-3.5 text-slate-400">
                                <div>{new Date(ord.createdAt).toLocaleDateString()}</div>
                                {ord.deliverySlot && (
                                  <div className="text-[10px] text-sky-400 font-mono mt-0.5">{ord.deliverySlot}</div>
                                )}
                                {ord.deliveryNotes && (
                                  <div className="text-[10px] text-amber-300 mt-0.5" title="Order Note">
                                    Note: {ord.deliveryNotes}
                                  </div>
                                )}
                              </td>
                              <td className="p-3.5 text-slate-200">
                                {ord.products.map((p) => {
                                  const requested = p.requestedQuantity ?? p.quantity;
                                  const delivered = p.deliveredQuantity ?? (ord.status === 'delivered' ? p.quantity : null);
                                  return `${p.name} (${delivered !== null && delivered !== requested ? `${delivered}/${requested}` : requested})`;
                                }).join(', ')}
                              </td>
                              <td className="p-3.5 text-xs font-mono text-slate-300">
                                Drop: {ord.bottlesDelivered} | Ret: {ord.bottlesReturned}
                              </td>
                              <td className="p-3.5 font-bold text-white">Rs. {ord.totalAmount}</td>
                              <td className="p-3.5">
                                <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                  ord.status === 'delivered'
                                    ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                                    : ord.status === 'cancelled'
                                    ? 'bg-rose-500/10 border border-rose-500/30 text-rose-400'
                                    : 'bg-amber-500/10 border border-amber-500/30 text-amber-400'
                                }`}>
                                  {ord.status.toUpperCase()}
                                </span>
                              </td>
                            </tr>
                          ))}
                          {filteredOrders.length === 0 && (
                            <tr>
                              <td colSpan="5" className="p-8 text-center text-slate-500">
                                No order records found for this customer.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex items-center justify-between px-4 py-3 border-t border-marine-800 bg-marine-card/30">
                      <div className="flex items-center gap-4">
                        <span className="text-xs text-slate-400">
                          Showing {filteredOrders.length > 0 ? (recordsOrderPage - 1) * recordsPerPage + 1 : 0} to {Math.min(recordsOrderPage * recordsPerPage, filteredOrders.length)} of {filteredOrders.length}
                        </span>
                        <div className="flex items-center gap-2 text-xs text-slate-400 border-l border-marine-800 pl-4">
                          <span>Rows per page:</span>
                          <select 
                            value={recordsPerPage}
                            onChange={(e) => {
                              setRecordsPerPage(Number(e.target.value));
                              setRecordsOrderPage(1);
                              setRecordsPaymentPage(1);
                            }}
                            className="bg-marine-950 border border-marine-800 rounded p-1 text-xs focus:outline-none cursor-pointer"
                          >
                            <option value={5}>5</option>
                            <option value={10}>10</option>
                            <option value={20}>20</option>
                            <option value={50}>50</option>
                          </select>
                        </div>
                      </div>
                      
                      {filteredOrders.length > recordsPerPage && (
                        <div className="flex gap-1">
                          <button
                            onClick={() => setRecordsOrderPage(prev => Math.max(1, prev - 1))}
                            disabled={recordsOrderPage === 1}
                            className="px-2.5 py-1 text-xs font-semibold text-slate-300 bg-marine-950 border border-marine-800 rounded disabled:opacity-30 disabled:cursor-not-allowed hover:bg-marine-800 transition-colors"
                          >
                            Prev
                          </button>
                          <button
                            onClick={() => setRecordsOrderPage(prev => Math.min(totalPages, prev + 1))}
                            disabled={recordsOrderPage === totalPages}
                            className="px-2.5 py-1 text-xs font-semibold text-slate-300 bg-marine-950 border border-marine-800 rounded disabled:opacity-30 disabled:cursor-not-allowed hover:bg-marine-800 transition-colors"
                          >
                            Next
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Payments Sub-tab Content */}
              {recordsSubTab === 'payments' && (() => {
                const filteredPayments = payments.filter(p => p.customerId?._id === selectedCustForRecords.customerId || p.customerId === selectedCustForRecords.customerId);
                const totalPages = Math.ceil(filteredPayments.length / recordsPerPage) || 1;
                const currentData = filteredPayments.slice((recordsPaymentPage - 1) * recordsPerPage, recordsPaymentPage * recordsPerPage);

                return (
                  <div className="flex flex-col">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[550px]">
                        <thead>
                          <tr className="bg-marine-card/50 text-slate-400 text-xs font-bold uppercase tracking-wider">
                            <th className="p-3.5">Transaction Date</th>
                            <th className="p-3.5">Mode</th>
                            <th className="p-3.5">Agent Name</th>
                            <th className="p-3.5 text-emerald-400">Amount Received</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-marine-800/40 text-sm">
                          {currentData.map((p) => (
                            <tr key={p._id} className="hover:bg-marine-card/20 transition-colors">
                              <td className="p-3.5 text-slate-400">
                                {new Date(p.paymentDate).toLocaleDateString()}
                              </td>
                              <td className="p-3.5 text-slate-300 uppercase font-mono text-xs">
                                {p.paymentMethod}
                              </td>
                              <td className="p-3.5 text-xs" title={p.notes || undefined}>
                                {p.collectedByAgentId ? (
                                  <span className="font-semibold text-sky-300">
                                    {p.collectedByAgentId?.name ||
                                      agents.find((a) => a._id === (p.collectedByAgentId?._id || p.collectedByAgentId))?.name ||
                                      'Agent'}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-semibold text-[11px]">
                                    Admin
                                  </span>
                                )}
                              </td>
                              <td className="p-3.5 font-extrabold text-emerald-400">
                                + Rs. {p.amount}
                              </td>
                            </tr>
                          ))}
                          {filteredPayments.length === 0 && (
                            <tr>
                              <td colSpan="4" className="p-8 text-center text-slate-500">
                                No payment records found for this customer.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex items-center justify-between px-4 py-3 border-t border-marine-800 bg-marine-card/30">
                      <div className="flex items-center gap-4">
                        <span className="text-xs text-slate-400">
                          Showing {filteredPayments.length > 0 ? (recordsPaymentPage - 1) * recordsPerPage + 1 : 0} to {Math.min(recordsPaymentPage * recordsPerPage, filteredPayments.length)} of {filteredPayments.length}
                        </span>
                        <div className="flex items-center gap-2 text-xs text-slate-400 border-l border-marine-800 pl-4">
                          <span>Rows per page:</span>
                          <select 
                            value={recordsPerPage}
                            onChange={(e) => {
                              setRecordsPerPage(Number(e.target.value));
                              setRecordsOrderPage(1);
                              setRecordsPaymentPage(1);
                            }}
                            className="bg-marine-950 border border-marine-800 rounded p-1 text-xs focus:outline-none cursor-pointer"
                          >
                            <option value={5}>5</option>
                            <option value={10}>10</option>
                            <option value={20}>20</option>
                            <option value={50}>50</option>
                          </select>
                        </div>
                      </div>
                      
                      {filteredPayments.length > recordsPerPage && (
                        <div className="flex gap-1">
                          <button
                            onClick={() => setRecordsPaymentPage(prev => Math.max(1, prev - 1))}
                            disabled={recordsPaymentPage === 1}
                            className="px-2.5 py-1 text-xs font-semibold text-slate-300 bg-marine-950 border border-marine-800 rounded disabled:opacity-30 disabled:cursor-not-allowed hover:bg-marine-800 transition-colors"
                          >
                            Prev
                          </button>
                          <button
                            onClick={() => setRecordsPaymentPage(prev => Math.min(totalPages, prev + 1))}
                            disabled={recordsPaymentPage === totalPages}
                            className="px-2.5 py-1 text-xs font-semibold text-slate-300 bg-marine-950 border border-marine-800 rounded disabled:opacity-30 disabled:cursor-not-allowed hover:bg-marine-800 transition-colors"
                          >
                            Next
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

          </section>
        )}

        {activeTab === 'agents' && (
          <VendorAgentsPanel
            agents={agents}
            authFetch={authFetch}
            onAgentsUpdated={fetchData}
            canCreateAgents={Boolean(isSubActive)}
          />
        )}

        {/* DELIVERIES TAB */}
        {activeTab === 'deliveries' && (
          <section className="space-y-6 animate-tab-transition">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
              <div>
                <h1 className="text-xl md:text-2xl font-bold text-white">Sales</h1>
                <p className="text-xs md:text-sm text-slate-400 mt-1">Log bottle drop-offs and empty returns. Showing records from the last 30 days.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                <div
                  className="inline-flex rounded-lg border border-marine-700 bg-marine-950 p-1"
                  role="group"
                  aria-label="Filter delivery log"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setDeliveryLogFilter('all');
                      setDeliveryLogPage(1);
                    }}
                    aria-pressed={deliveryLogFilter === 'all'}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      deliveryLogFilter === 'all'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeliveryLogFilter('today-delivered');
                      setDeliveryLogPage(1);
                    }}
                    aria-pressed={deliveryLogFilter === 'today-delivered'}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      deliveryLogFilter === 'today-delivered'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Today Delivered
                  </button>
                </div>
                <button
                  onClick={() => { setError(''); setSuccess(''); setShowOrderModal(true); }}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-sm font-semibold cursor-pointer transition-colors"
                >
                  <Plus size={16} />
                  Log Delivery
                </button>
              </div>
            </div>

            <div className="glass-panel rounded-2xl border border-marine-800">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr className="bg-marine-card border-b border-marine-800 text-slate-400 text-xs font-bold uppercase tracking-wider">
                      <th className="p-4">Date / Slot</th>
                      <th className="p-4">Client</th>
                      <th className="p-4">Products (Qty)</th>
                      <th className="p-4">Bottles Log</th>
                      <th className="p-4">Cost (Rs)</th>
                      <th className="p-4">Delivery Agent</th>
                      <th className="p-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-marine-800/40 text-sm">
                    {deliveryLogPageOrders.map((ord) => (
                      <tr key={ord._id} className="hover:bg-marine-card/30 transition-colors">
                        <td className="p-4 text-slate-400">
                          <div>{new Date(ord.status === 'delivered' && ord.deliveryDate ? ord.deliveryDate : ord.createdAt).toLocaleDateString()}</div>
                          {ord.status === 'delivered' && ord.deliveryDate && (
                            <div className="text-[10px] text-emerald-400 font-mono mt-0.5" title="Delivered Time">
                              Delivered: {new Date(ord.deliveryDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          )}
                          {ord.deliveryNotes && (
                            <div className="text-[10px] text-amber-300 mt-0.5" title="Order Note">
                              Note: {ord.deliveryNotes}
                            </div>
                          )}
                        </td>
                        <td className="p-4">
                          <div className="font-semibold text-white">{ord.customerId?.name}</div>
                          <div className="text-[10px] text-slate-400">{ord.customerId?.phone}</div>
                          {ord.deliveryAddress && (
                            <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-1 font-normal" title="Delivery Address">
                              <MapPin size={10} className="text-sky-400 shrink-0" />
                              <span className="truncate max-w-[180px]">{ord.deliveryAddress}</span>
                            </div>
                          )}
                        </td>
                        <td className="p-4 text-slate-200">
                          {ord.products.map((p) => {
                            const requested = p.requestedQuantity ?? p.quantity;
                            const delivered = p.deliveredQuantity ?? (ord.status === 'delivered' ? p.quantity : null);
                            return `${p.name} (${delivered !== null && delivered !== requested ? `${delivered}/${requested}` : requested})`;
                          }).join(', ')}
                        </td>
                        <td className="p-4 text-xs font-mono text-slate-300">
                          Drop: {ord.bottlesDelivered} | Ret: {ord.bottlesReturned}
                        </td>
                        <td className="p-4 font-bold text-white">
                          <div>Rs. {ord.totalAmount}</div>
                          {ord.status === 'delivered' && (() => {
                            const linkedPaid = payments
                              .filter((p) => p.status !== 'cancelled' && (p.orderId === ord._id || (p.notes && p.notes.includes(ord._id.slice(-6)))))
                              .reduce((sum, p) => sum + Number(p.amount || 0), 0);
                            const paidAmt = ord.paidOnDelivery > 0 ? Number(ord.paidOnDelivery) : linkedPaid;
                            const orderTotal = Number(ord.totalAmount || 0);
                            const custRec = customers.find((c) => (c.customerId || c._id) === (ord.customerId?._id || ord.customerId));
                            const custBalance = Number(custRec?.balance || 0);

                            const balanceLeft = Math.max(0, orderTotal - paidAmt);

                            let statusKey = ord.deliveryPaymentStatus;
                            if (!statusKey) {
                              if (paidAmt > orderTotal) statusKey = 'advance';
                              else if (paidAmt >= orderTotal && orderTotal > 0) statusKey = 'paid';
                              else if (paidAmt > 0 && paidAmt < orderTotal) statusKey = 'partial';
                              else if (custBalance <= 0) statusKey = 'adjust_from_advance';
                              else statusKey = 'pay_later';
                            }

                            const badgeMap = {
                              paid: {
                                label: paidAmt > 0 ? `Paid (Rs. ${paidAmt})` : 'Paid',
                                cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              },
                              partial: {
                                label: `Paid Rs. ${paidAmt} | Balance: Rs. ${balanceLeft}`,
                                cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                              },
                              pay_later: {
                                label: 'Pay Later',
                                cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              },
                              advance: {
                                label: paidAmt > 0 ? `Advance (Rs. ${paidAmt})` : 'Advance',
                                cls: 'bg-sky-500/15 text-sky-400 border-sky-500/30'
                              },
                              adjust_from_advance: {
                                label: 'Adjust from Advance',
                                cls: 'bg-teal-500/15 text-teal-400 border-teal-500/30'
                              }
                            };
                            const badge = badgeMap[statusKey] || badgeMap.pay_later;
                            return (
                              <span className={`inline-block mt-1 px-2 py-0.5 rounded border text-[10px] font-bold ${badge.cls}`}>
                                {badge.label}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="p-4">
                          {ord.status === 'delivered' ? (
                            <div>
                              <span className="text-xs font-semibold text-slate-300 block">
                                {ord.deliveryAgentId?.name || 'Admin'}
                              </span>
                              {ord.deliveryDate && (
                                <span className="text-[10px] text-emerald-400 font-mono block mt-0.5">
                                  {new Date(ord.deliveryDate).toLocaleString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-300">{'\u2014'}</span>
                          )}
                        </td>
                        <td className="p-4">
                          <div className="flex flex-col items-start gap-1.5">
                            <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                              ord.status === 'delivered'
                                ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                                : ord.status === 'cancelled'
                                ? 'bg-rose-500/10 border border-rose-500/30 text-rose-400'
                                : 'bg-amber-500/10 border border-amber-500/30 text-amber-400'
                            }`}>
                              {ord.status.toUpperCase()}
                            </span>
                            {ord.status === 'pending' && (
                              <button
                                onClick={() => {
                                  if (window.confirm(`Cancel order #${ord._id.slice(-6)} for ${ord.customerId?.name || 'customer'}?`)) {
                                    handleProcessOrder(ord._id, 'cancelled');
                                  }
                                }}
                                disabled={!isSubActive}
                                className="px-2 py-0.5 bg-rose-600/20 border border-rose-500/30 hover:bg-rose-600 text-rose-300 hover:text-white rounded text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-40"
                                title="Cancel Order"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {displayedDeliveryOrders.length === 0 && (
                      <tr>
                        <td colSpan="7" className="p-8 text-center text-slate-500">
                          {deliveryLogFilter === 'today-delivered'
                            ? 'No deliveries completed today.'
                            : 'No delivery despatches logged yet.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-3 border-t border-marine-800 bg-marine-card/30 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-slate-400">
                  Showing {displayedDeliveryOrders.length > 0
                    ? (currentDeliveryLogPage - 1) * deliveryLogPageSize + 1
                    : 0}
                  {' '}to {Math.min(currentDeliveryLogPage * deliveryLogPageSize, displayedDeliveryOrders.length)}
                  {' '}of {displayedDeliveryOrders.length} deliveries
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">
                    Page {currentDeliveryLogPage} of {deliveryLogTotalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDeliveryLogPage((page) => Math.max(1, page - 1))}
                    disabled={currentDeliveryLogPage === 1}
                    className="rounded-lg border border-marine-700 px-3 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-marine-800 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryLogPage((page) => Math.min(deliveryLogTotalPages, page + 1))}
                    disabled={currentDeliveryLogPage === deliveryLogTotalPages}
                    className="rounded-lg border border-marine-700 px-3 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-marine-800 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* PAYMENTS TAB */}
        {activeTab === 'payments' && (
          <section className="space-y-6 animate-tab-transition">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
              <div>
                <h1 className="text-xl md:text-2xl font-bold text-white">Payment Collections</h1>
                <p className="text-xs md:text-sm text-slate-400 mt-1">Record collections and review payments from the last 30 days.</p>
              </div>
              <button
                onClick={() => {
                  setError('');
                  setSuccess('');
                  setPayCustId('');
                  setPayAmount('');
                  setPayMethod('cash');
                  setPayNotes('');
                  setShowPaymentModal(true);
                }}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-sm font-semibold cursor-pointer transition-colors self-start sm:self-center"
              >
                <Plus size={16} />
                Record Collection
              </button>
            </div>

            {/* Today's Collection & Agent-Wise Breakdown Cards */}
            {(() => {
              const todayStr = getDateInputValue();
              const todayPayments = payments.filter((p) => {
                if (p.status === 'cancelled' || p.status === 'refunded') return false;
                if (!p.paymentDate) return false;
                return getDateInputValue(new Date(p.paymentDate)) === todayStr;
              });

              const todayTotal = todayPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
              const todayCash = todayPayments
                .filter((p) => p.paymentMethod === 'cash')
                .reduce((sum, p) => sum + Number(p.amount || 0), 0);
              const todayOnline = todayPayments
                .filter((p) => p.paymentMethod === 'online')
                .reduce((sum, p) => sum + Number(p.amount || 0), 0);

              return (
                <div className="space-y-4">
                  {/* Overall Today Collection Card */}
                  <div className="glass-panel p-5 rounded-2xl border border-emerald-500/30 bg-white dark:bg-gradient-to-r dark:from-emerald-950/30 dark:via-marine-card dark:to-sky-950/20">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                          Today&apos;s Total Collection ({new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })})
                        </span>
                        <div className="text-3xl font-black text-slate-900 dark:text-white mt-1 font-mono">
                          Rs. {todayTotal.toLocaleString('en-IN')}
                        </div>
                        <span className="text-xs text-slate-600 dark:text-slate-400 mt-1 block">
                          {todayPayments.length} transaction{todayPayments.length === 1 ? '' : 's'} collected today
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:min-w-[260px]">
                        <div className="rounded-xl bg-slate-50 dark:bg-marine-950/70 border border-slate-200 dark:border-marine-800 px-3.5 py-2.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 block">Cash Today</span>
                          <span className="text-lg font-extrabold text-slate-900 dark:text-white font-mono">
                            Rs. {todayCash.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="rounded-xl bg-slate-50 dark:bg-marine-950/70 border border-slate-200 dark:border-marine-800 px-3.5 py-2.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400 block">Online Today</span>
                          <span className="text-lg font-extrabold text-slate-900 dark:text-white font-mono">
                            Rs. {todayOnline.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="glass-panel rounded-2xl border border-marine-800">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead>
                    <tr className="bg-marine-card border-b border-marine-800 text-slate-400 text-xs font-bold uppercase tracking-wider">
                      <th className="p-4">Transaction Date</th>
                      <th className="p-4">Customer</th>
                      <th className="p-4">Mode</th>
                      <th className="p-4">Agent Name</th>
                      <th className="p-4 text-emerald-400">Amount Received</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-marine-800/40 text-sm">
                    {recentPayments.map((p) => (
                      <tr key={p._id} className="hover:bg-marine-card/30 transition-colors">
                        <td className="p-4 text-slate-400">
                          {new Date(p.paymentDate).toLocaleDateString()}
                        </td>
                        <td className="p-4">
                          <div className="font-semibold text-white">{p.customerId?.name}</div>
                          <div className="text-[10px] text-slate-400">{p.customerId?.phone}</div>
                        </td>
                        <td className="p-4 text-slate-300 uppercase font-mono text-xs">
                          {p.paymentMethod}
                        </td>
                        <td className="p-4 text-xs" title={p.notes || undefined}>
                          {p.collectedByAgentId ? (
                            <span className="font-semibold text-sky-300">
                              {p.collectedByAgentId?.name ||
                                agents.find((a) => a._id === (p.collectedByAgentId?._id || p.collectedByAgentId))?.name ||
                                'Agent'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-semibold text-[11px]">
                              Admin
                            </span>
                          )}
                        </td>
                        <td className="p-4 font-extrabold text-emerald-400">
                          + Rs. {p.amount}
                        </td>
                      </tr>
                    ))}
                    {recentPayments.length === 0 && (
                      <tr>
                        <td colSpan="5" className="p-8 text-center text-slate-500">
                          No payment collections recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && (
          <section className="space-y-6 animate-tab-transition">
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-white">Console Settings</h1>
              <p className="text-xs md:text-sm text-slate-400 mt-1">Manage profile information and customer payment keys.</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Profile Details Form */}
              <div className="glass-panel rounded-2xl p-6 border border-marine-800 space-y-4">
                <h2 className="text-lg font-bold text-white flex items-center gap-2 border-b border-marine-850 pb-3">
                  Vendor Profile Details
                </h2>
                <form onSubmit={handleUpdateSettings} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Vendor/Business Name</label>
                      <input
                        type="text"
                        required
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Registered Phone</label>
                      <input
                        type="tel"
                        required
                        value={profilePhone}
                        onChange={(e) => setProfilePhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Email Address</label>
                    <input
                      type="email"
                      required
                      value={profileEmail}
                      onChange={(e) => setProfileEmail(e.target.value)}
                      className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Business Address</label>
                    <textarea
                      value={profileAddress}
                      onChange={(e) => setProfileAddress(e.target.value)}
                      rows="3"
                      className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Change Password (leave blank to keep current)</label>
                    <div className="relative">
                      <input
                        type={showProfilePassword ? 'text' : 'password'}
                        value={profilePassword}
                        onChange={(e) => setProfilePassword(e.target.value)}
                        placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
                        className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 pr-11 text-sm text-white focus:outline-none focus:border-sky-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowProfilePassword((visible) => !visible)}
                        aria-label={showProfilePassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-sky-400"
                      >
                        {showProfilePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  {/* UPI section inside settings */}
                  <div className="border-t border-marine-850 pt-4 mt-6">
                    <h3 className="text-sm font-bold text-sky-400 uppercase tracking-wider mb-3">Customer Online Payment Setup</h3>
                    <p className="text-xs text-slate-400 mb-4">
                      Enter your UPI ID to let delivery agents show customers a payment QR code during delivery.
                    </p>
                    <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">UPI ID</label>
                    <input
                      type="text"
                      autoComplete="off"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@bank"
                      className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full mt-6 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {loading ? 'Saving Settings...' : 'Save All Settings'}
                  </button>
                </form>
              </div>

              {/* Right Column: Delivery Slots & Setup Instructions */}
              <div className="space-y-8">
                {/* Delivery Slots Configuration */}
                <div className="glass-panel rounded-2xl p-6 border border-marine-800 space-y-4">
                  <h2 className="text-lg font-bold text-white flex items-center gap-2 border-b border-marine-850 pb-3">
                    <Truck size={18} className="text-sky-400" />
                    Delivery Slots Setup
                  </h2>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Set up your business's active delivery windows. Your clients will choose from these slots when filing a delivery request.
                  </p>

                  <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                    {profileSlots.map((slot, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-3 bg-marine-950/60 border border-marine-850 rounded-xl hover:border-sky-500/20 transition-all"
                      >
                        <span className="text-sm font-semibold text-slate-200">{slot}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileSlots(profileSlots.filter((_, i) => i !== index));
                          }}
                          className="p-1 hover:bg-rose-500/10 text-slate-500 hover:text-rose-400 rounded transition-all cursor-pointer animate-all"
                          title="Delete slot"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))}
                    {profileSlots.length === 0 && (
                      <div className="text-center py-6 text-slate-500 text-xs border border-dashed border-marine-800 rounded-xl">
                        No delivery slots set. Default intervals will apply if left blank.
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 pt-2">
                    <input
                      type="text"
                      value={newSlotText}
                      onChange={(e) => setNewSlotText(e.target.value)}
                      placeholder="e.g. Early Morning (6 AM - 8 AM)"
                      className="flex-1 bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newSlotText.trim()) return;
                        if (profileSlots.includes(newSlotText.trim())) {
                          alert('This delivery slot already exists.');
                          return;
                        }
                        setProfileSlots([...profileSlots, newSlotText.trim()]);
                        setNewSlotText('');
                      }}
                      className="px-4 py-2 bg-sky-600/15 hover:bg-sky-600 border border-sky-500/30 hover:border-sky-500 text-sky-400 hover:text-white rounded-lg text-sm font-bold transition-all cursor-pointer"
                    >
                      Add Slot
                    </button>
                  </div>
                  <div className="border-t border-marine-850 pt-4 flex flex-col sm:flex-row items-center justify-between gap-3 mt-4">
                    <p className="text-[10px] text-slate-500 italic">
                      * Saves all console profile and delivery settings.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleUpdateSettings()}
                      disabled={loading}
                      className="w-full sm:w-auto px-5 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {loading ? 'Saving Slots...' : 'Save Time Slots'}
                    </button>
                  </div>
                </div>

                {/* Guide/Info Panel */}
                <div className="glass-panel rounded-2xl p-6 border border-marine-800 space-y-4 text-xs text-slate-400">
                  <h2 className="text-lg font-bold text-white flex items-center gap-2 border-b border-marine-850 pb-3">
                    Setup Instructions
                  </h2>
                  <div className="space-y-3 leading-relaxed">
                    <span className="font-bold text-white block mb-1">Configuring UPI for Delivery Collections:</span>
                    <p>1. Enter your UPI ID in Customer Online Payment Setup and save your settings.</p>
                    <p>2. When an agent selects Online during delivery, the app shows a QR code for this UPI ID.</p>
                    <p>3. The customer pays using the QR code. The agent enters the amount received and submits the delivery.</p>
                    <p className="p-3 bg-marine-card/50 border border-marine-850 rounded text-slate-400">
                      <span className="font-bold text-amber-400 block mb-1">Note:</span>
                      Agents must confirm the payment in their UPI app before recording the amount collected.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

      </main>

      {/* MODAL: ADD / EDIT PRODUCT */}
      {showProductModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="w-full max-w-md max-h-[calc(100dvh_-_2rem)] overflow-y-auto glass-panel-glow rounded-2xl p-6 border border-sky-500/30">
            <h2 className="text-xl font-bold text-white mb-4">
              {isStockUpdateOnly ? `Add Stock: ${prodName}` : (editingProduct ? 'Edit Product' : 'Add Product')}
            </h2>
            {error && (
              <div className="p-3 mb-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {error}
              </div>
            )}
            <form onSubmit={handleSaveProduct} className="space-y-4">
              {!isStockUpdateOnly && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Product Name</label>
                    <input
                      type="text"
                      required
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      placeholder="e.g. 20 Litre Mineral Jar"
                      className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Selling Price (Rs)</label>
                      <input
                        type="number"
                        required
                        min="0"
                        step="any"
                        value={prodPrice}
                        onChange={(e) => setProdPrice(e.target.value)}
                        placeholder="e.g. 50"
                        className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Purchase Cost (Rs)</label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={prodPurchasePrice}
                        onChange={(e) => setProdPurchasePrice(e.target.value)}
                        placeholder="e.g. 30"
                        className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Size (e.g. 20L)</label>
                      <input
                        type="text"
                        value={prodQty}
                        onChange={(e) => setProdQty(e.target.value)}
                        placeholder="e.g. 20L"
                        className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>
                  {prodPrice !== '' && prodPurchasePrice !== '' && (
                    <div className="flex items-center justify-between p-2.5 rounded-lg bg-sky-950/40 border border-sky-800/40 text-xs text-sky-300">
                      <span>Standard Margin per unit:</span>
                      <span className="font-bold text-emerald-400">
                        Rs. {(Number(prodPrice) - Number(prodPurchasePrice)).toFixed(2)} ({Number(prodPrice) > 0 ? (((Number(prodPrice) - Number(prodPurchasePrice)) / Number(prodPrice)) * 100).toFixed(0) : 0}%)
                      </span>
                    </div>
                  )}
                  <div className="rounded-lg border border-marine-800 bg-marine-950/60 p-3 space-y-3">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prodIsReturnable}
                        onChange={(e) => setProdIsReturnable(e.target.checked)}
                        className="w-4 h-4 rounded text-sky-600 bg-marine-900 border-marine-700 focus:ring-0 focus:outline-none"
                      />
                      <div>
                        <span className="text-xs font-bold text-white block">Returnable Jar Container</span>
                        <span className="text-[11px] text-slate-400 block">
                          Tracks empty jar collections and return balances. Uncheck for disposable/consumable bottles.
                        </span>
                      </div>
                    </label>

                    {prodIsReturnable && (
                      <div className="pt-2 border-t border-marine-800/80">
                        <label className="block text-xs font-semibold text-slate-400 uppercase mb-1.5">
                          Refundable Security Deposit per Jar (Rs)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={prodSecurityDeposit}
                          onChange={(e) => setProdSecurityDeposit(e.target.value)}
                          placeholder="e.g. 150 (charged only on customer's first order)"
                          className="w-full bg-marine-900 border border-marine-700 rounded-lg p-2 text-sm text-white focus:outline-none focus:border-sky-500"
                        />
                        <span className="text-[10px] text-slate-500 mt-1 block">
                          Only charged on the customer's first returnable order with your business.
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="rounded-lg border border-marine-800 bg-marine-950/60 p-3">
                    <span className="block text-xs font-semibold uppercase text-slate-400">Availability Status</span>
                    <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getStockStatus(editingProduct?.stock).className}`}>
                      {getStockStatus(editingProduct?.stock).label}
                    </span>
                    <p className="mt-2 text-xs text-slate-500">Updates automatically based on available stock.</p>
                  </div>
                </>
              )}
              {isStockUpdateOnly && (
                <div>
                  <p className="mb-4 rounded-lg border border-marine-800 bg-marine-950/60 p-3 text-sm text-slate-300">
                    Current stock: <span className="font-bold text-white">{Number(editingProduct?.stock || 0)} units</span>
                  </p>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Stock to add</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    placeholder="Number of units to add"
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              )}
              {!isStockUpdateOnly && (
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Description / Details</label>
                  <textarea
                    value={prodDesc}
                    onChange={(e) => setProdDesc(e.target.value)}
                    placeholder="Details about water source, container, etc."
                    rows="3"
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              )}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setSuccess('');
                    setShowProductModal(false);
                    setEditingProduct(null);
                    setProdName('');
                    setProdPrice('');
                    setProdDesc('');
                    setProdQty('');
                    setProdStock('');
                    setIsStockUpdateOnly(false);
                  }}
                  className="flex-1 py-2.5 border border-marine-850 rounded-lg text-slate-400 font-semibold text-sm hover:bg-marine-card cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm rounded-lg cursor-pointer"
                >
                  {isStockUpdateOnly ? 'Add Stock' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD PURCHASE / STOCK INWARD */}
      {showPurchaseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="w-full max-w-lg max-h-[calc(100dvh_-_2rem)] overflow-y-auto glass-panel-glow rounded-2xl p-6 border border-emerald-500/30">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <ShoppingBag size={20} />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white leading-tight">Record Stock Purchase</h2>
                <p className="text-xs text-slate-400 mt-0.5">Inward stock will automatically be added to product available inventory.</p>
              </div>
            </div>

            {error && (
              <div className="p-3 mb-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleRecordPurchase} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Select Product to Restock *</label>
                <select
                  required
                  value={purchaseProdId}
                  onChange={(e) => setPurchaseProdId(e.target.value)}
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                  <option value="">-- Choose a Product --</option>
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.quantity || 'Standard'}) â€” Current stock: {p.stock || 0}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Quantity (Units) *</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={purchaseQty}
                    onChange={(e) => {
                      const q = e.target.value;
                      setPurchaseQty(q);
                      if (purchaseUnitCost && Number(purchaseUnitCost) > 0) {
                        setPurchaseTotalAmount(String(Number(purchaseUnitCost) * Number(q)));
                      }
                    }}
                    placeholder="e.g. 50"
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Unit Cost (Rs) [Optional]</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={purchaseUnitCost}
                    onChange={(e) => {
                      const cost = e.target.value;
                      setPurchaseUnitCost(cost);
                      if (purchaseQty && Number(purchaseQty) > 0) {
                        setPurchaseTotalAmount(String(Number(cost) * Number(purchaseQty)));
                      }
                    }}
                    placeholder="e.g. 40"
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Total Amount (Rs)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={purchaseTotalAmount}
                    onChange={(e) => setPurchaseTotalAmount(e.target.value)}
                    placeholder="e.g. 2000"
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Supplier / Factory Name (Optional)</label>
                  <select
                    value={purchaseSupplier}
                    onChange={(e) => setPurchaseSupplier(e.target.value)}
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">-- Choose a Supplier (Optional) --</option>
                    {suppliers.map((supplier) => (
                      <option key={supplier.name} value={supplier.name}>
                        {supplier.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Amount Paid (Rs)</label>
                  <input
                    type="number"
                    min="0"
                    max={Number(purchaseTotalAmount) || 0}
                    step="0.01"
                    value={purchaseAmountPaid}
                    onChange={(e) => setPurchaseAmountPaid(e.target.value)}
                    placeholder="e.g. 1500"
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Invoice / Bill Number</label>
                  <input
                    type="text"
                    value={purchaseInvoice}
                    onChange={(e) => setPurchaseInvoice(e.target.value)}
                    placeholder="e.g. INV-2026-089"
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Purchase Date</label>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Notes / Truck Details</label>
                <input
                  type="text"
                  value={purchaseNotes}
                  onChange={(e) => setPurchaseNotes(e.target.value)}
                  placeholder="e.g. Received via Vehicle WB-04-1234, 50 jars intact"
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setSuccess('');
                    setShowPurchaseModal(false);
                    setPurchaseProdId('');
                    setPurchaseQty('');
                    setPurchaseSupplier('');
                    setPurchaseUnitCost('');
                    setPurchaseTotalAmount('');
                    setPurchaseInvoice('');
                    setPurchaseNotes('');
                    setPurchaseDate('');
                  }}
                  className="flex-1 py-2.5 border border-marine-850 rounded-lg text-slate-400 font-semibold text-sm hover:bg-marine-card cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm rounded-lg cursor-pointer transition-colors shadow-md shadow-emerald-950/30"
                >
                  Confirm &amp; Add Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PURCHASE BILL RECEIPT */}
      {selectedPurchaseBill && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md"
          onClick={() => setSelectedPurchaseBill(null)}
        >
          <div
            className="w-full max-w-lg max-h-[calc(100dvh_-_2rem)] overflow-y-auto glass-panel-glow rounded-2xl border border-sky-500/30 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Receipt Top Banner */}
            <div className="bg-gradient-to-r from-sky-950/80 via-marine-card to-emerald-950/50 px-6 py-5 border-b border-dashed border-marine-700 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/25">
                  <FileText size={22} />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-sky-400 block">
                    Purchase Bill / Inward Receipt
                  </span>
                  <h2 className="text-lg font-extrabold text-white font-mono mt-0.5">
                    {selectedPurchaseBill.invoiceNumber || `PUR-${String(selectedPurchaseBill._id || '').slice(-6).toUpperCase()}`}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPurchaseBill(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close purchase bill"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Supplier & Billing Metadata */}
              <div className="grid grid-cols-2 gap-4 rounded-xl bg-marine-950/60 border border-marine-800 p-4 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Supplier / Source</span>
                  <span className="text-sm font-semibold text-white mt-0.5 block">
                    {selectedPurchaseBill.supplierName || 'Self / Plant'}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Bill Date</span>
                  <span className="text-sm font-mono font-semibold text-slate-200 mt-0.5 block">
                    {selectedPurchaseBill.purchaseDate
                      ? new Date(selectedPurchaseBill.purchaseDate).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric'
                        })
                      : 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Billed To</span>
                  <span className="text-xs font-medium text-slate-300 mt-0.5 block">
                    {user?.name || 'Vendor Account'}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Recorded On</span>
                  <span className="text-xs font-mono text-slate-400 mt-0.5 block">
                    {selectedPurchaseBill.createdAt
                      ? new Date(selectedPurchaseBill.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : 'â€”'}
                  </span>
                </div>
              </div>

              {/* Line Item Table */}
              <div className="rounded-xl border border-marine-800 overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-marine-card/80 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-marine-800">
                      <th className="py-2.5 px-3.5">Item</th>
                      <th className="py-2.5 px-3.5 text-right">Qty</th>
                      <th className="py-2.5 px-3.5 text-right">Unit Cost</th>
                      <th className="py-2.5 px-3.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="text-sm">
                    <tr className="bg-marine-950/30">
                      <td className="py-3 px-3.5 font-semibold text-white">
                        {selectedPurchaseBill.productName}
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono font-bold text-emerald-400">
                        +{selectedPurchaseBill.quantity}
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono text-slate-300">
                        Rs. {Number(selectedPurchaseBill.unitCost || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono font-bold text-white">
                        Rs. {Number(selectedPurchaseBill.totalAmount || 0).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Notes if present */}
              {selectedPurchaseBill.notes && (
                <div className="rounded-xl bg-amber-500/5 border border-amber-500/20 px-4 py-3 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block mb-0.5">Bill Notes</span>
                  <p className="text-slate-300 leading-relaxed">{selectedPurchaseBill.notes}</p>
                </div>
              )}

              {/* Dashed Receipt Total */}
              <div className="border-t border-dashed border-marine-700 pt-4 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-400 block">Total Bill Amount</span>
                  <span className="text-[11px] text-emerald-400">Stock inward verified (+{selectedPurchaseBill.quantity} units)</span>
                </div>
                <div className="text-2xl font-black text-white font-mono">
                  Rs. {Number(selectedPurchaseBill.totalAmount || 0).toLocaleString('en-IN')}
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 py-2.5 border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 rounded-lg font-semibold text-sm cursor-pointer transition-colors"
                >
                  Print Bill
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPurchaseBill(null)}
                  className="flex-1 py-2.5 bg-marine-card hover:bg-marine-800 border border-marine-700 text-white font-semibold text-sm rounded-lg cursor-pointer transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showSupplierManagerModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setShowSupplierManagerModal(false)}
        >
          <div
            className="glass-panel-glow flex max-h-[calc(100dvh_-_2rem)] w-full max-w-2xl flex-col rounded-2xl border border-sky-500/30 p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-white">Manage Suppliers</h2>
                <p className="mt-1 text-xs text-slate-400">Add, rename, or remove supplier accounts.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSupplierManagerModal(false)}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Close supplier manager"
              >
                <X size={18} />
              </button>
            </div>
            {error && <div className="mb-4 rounded-lg border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300">{error}</div>}
            <div className="mb-4 flex justify-end">
              <button
                type="button"
                onClick={() => handleOpenSupplierNameModal()}
                className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-sky-500"
              >
                <Plus size={16} />
                Add Supplier
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
              {suppliers.map((supplier) => (
                <div
                  key={supplier.name}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-marine-800 bg-marine-950/50 p-3"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-white">{supplier.name}</div>
                    <div className="mt-1 text-xs text-slate-400">
                      {supplier.transactionCount} bills · Balance Rs. {supplier.balanceAmount.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenSupplierNameModal(supplier.name)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/20"
                      aria-label={`Edit ${supplier.name}`}
                    >
                      <Edit size={14} />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSupplier(supplier)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20"
                      aria-label={`Remove ${supplier.name}`}
                    >
                      <Trash2 size={14} />
                      Remove
                    </button>
                  </div>
                </div>
              ))}
              {suppliers.length === 0 && (
                <div className="rounded-xl border border-dashed border-marine-700 p-8 text-center text-sm text-slate-400">
                  No suppliers yet. Add a supplier to get started.
                </div>
              )}
            </div>
            <p className="mt-4 border-t border-marine-800 pt-3 text-[11px] text-slate-500">
              Removing a supplier also removes its supplier ledger bills and payments. Stock purchases are not affected.
            </p>
          </div>
        </div>
      )}

      {showSupplierNameModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => {
            setShowSupplierNameModal(false);
            setSupplierNameEditTarget('');
          }}
        >
          <div
            className="glass-panel-glow w-full max-w-md rounded-2xl border border-sky-500/30 p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-xl font-bold text-white">{supplierNameEditTarget ? 'Edit Supplier' : 'Add Supplier'}</h2>
            <p className="mt-1 text-xs text-slate-400">
              {supplierNameEditTarget
                ? 'This updates the supplier name on its bills and payments.'
                : 'Add a supplier profile without creating a bill or changing stock.'}
            </p>
            {error && <div className="mt-4 rounded-lg border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300">{error}</div>}
            <form onSubmit={handleRenameSupplier} className="mt-5 space-y-4">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Supplier name *</label>
                <input
                  required
                  autoFocus
                  value={supplierNameInput}
                  onChange={(event) => setSupplierNameInput(event.target.value)}
                  maxLength={120}
                  className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                  placeholder="Supplier name"
                />
              </div>
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Phone Number</label>
                <input
                  type="tel"
                  value={supplierPhoneInput}
                  onChange={(event) => setSupplierPhoneInput(event.target.value)}
                  maxLength={30}
                  className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                  placeholder="e.g. 9876543210"
                />
              </div>
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Address</label>
                <textarea
                  rows="2"
                  value={supplierAddressInput}
                  onChange={(event) => setSupplierAddressInput(event.target.value)}
                  maxLength={300}
                  className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                  placeholder="Supplier address"
                />
              </div>
              <div className="flex justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowSupplierNameModal(false);
                    setSupplierNameEditTarget('');
                  }}
                  className="rounded-lg border border-marine-700 bg-marine-card px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-marine-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-sky-500"
                >
                  {supplierNameEditTarget ? 'Save Changes' : 'Add Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showSupplierBalancePaymentModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setShowSupplierBalancePaymentModal(false)}
        >
          <div
            className="glass-panel-glow w-full max-w-xl rounded-2xl border border-emerald-500/30 p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-xl font-bold text-white">Pay Supplier</h2>
            <p className="mt-1 text-xs text-slate-400">
              This payment reduces the supplier’s overall balance and is not assigned to a specific bill.
            </p>
            {error && <div className="mt-4 rounded-lg border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300">{error}</div>}
            <form onSubmit={handleRecordSupplierBalancePayment} className="mt-5 space-y-4">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Supplier *</label>
                <select
                  required
                  value={supplierBalancePaymentSupplierName}
                  onChange={(event) => setSupplierBalancePaymentSupplierName(event.target.value)}
                  className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                >
                  <option value="">Select supplier</option>
                  {suppliers
                    .filter((supplier) => supplier.balanceAmount > 0)
                    .map((supplier) => (
                      <option key={supplier.name} value={supplier.name}>
                        {supplier.name} - Rs. {supplier.balanceAmount.toLocaleString('en-IN')} due
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={supplierPaymentDate}
                    onChange={(event) => setSupplierPaymentDate(event.target.value)}
                    className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Payment Type *</label>
                  <select
                    required
                    value={supplierPaymentMethod}
                    onChange={(event) => setSupplierPaymentMethod(event.target.value)}
                    className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank transfer</option>
                    <option value="upi">UPI</option>
                    <option value="cheque">Cheque</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Payment Amount (Rs.) *</label>
                  <input
                    type="number"
                    min="0.01"
                    max={supplierBalancePaymentTarget?.balanceAmount || undefined}
                    step="0.01"
                    required
                    value={supplierPaymentAmount}
                    onChange={(event) => setSupplierPaymentAmount(event.target.value)}
                    className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                    placeholder="0.00"
                  />
                  {supplierBalancePaymentTarget && (
                    <p className="mt-1.5 text-xs text-amber-300">
                      Outstanding balance: Rs. {supplierBalancePaymentTarget.balanceAmount.toLocaleString('en-IN')}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowSupplierBalancePaymentModal(false)}
                  className="rounded-lg border border-marine-700 bg-marine-card px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-marine-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500"
                >
                  Record Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showSupplierTransactionModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => {
            setShowSupplierTransactionModal(false);
            setSupplierTransactionEditTarget(null);
          }}
        >
          <div
            className="glass-panel-glow max-h-[calc(100dvh_-_2rem)] w-full max-w-xl overflow-y-auto rounded-2xl border border-sky-500/30 p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-xl font-bold text-white">
              {supplierTransactionEditTarget ? 'Add Supplier Transaction' : 'New Supplier Transaction'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {supplierTransactionEditTarget
                ? 'Update bill details. Paid amount changes are recorded as payment-history adjustments.'
                : 'Record a supplier bill without changing inventory or stock.'}
            </p>
            {error && <div className="mt-4 rounded-lg border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300">{error}</div>}
            <form onSubmit={handleCreateSupplierTransaction} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Supplier *</label>
                  <input
                    required
                    list="supplier-name-options"
                    value={supplierTransactionName}
                    onChange={(event) => setSupplierTransactionName(event.target.value)}
                    maxLength={120}
                    className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                    placeholder="Supplier name"
                  />
                  <datalist id="supplier-name-options">
                    {suppliers.map((supplier) => <option key={supplier.name} value={supplier.name} />)}
                  </datalist>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Invoice / Reference</label>
                  <input
                    value={supplierTransactionInvoice}
                    onChange={(event) => setSupplierTransactionInvoice(event.target.value)}
                    maxLength={120}
                    className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                    placeholder="Optional reference"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Transaction Date *</label>
                  <input
                    type="date"
                    required
                    value={supplierTransactionDate}
                    onChange={(event) => setSupplierTransactionDate(event.target.value)}
                    className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Total Amount (Rs.) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={supplierTransactionTotal}
                    onChange={(event) => setSupplierTransactionTotal(event.target.value)}
                    className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                    placeholder="0.00"
                  />
                </div>
                {supplierTransactionEditTarget && (
                  <>
                    <div>
                      <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Amount Paid (Rs.)</label>
                      <input
                        type="number"
                        min="0"
                        max={Number(supplierTransactionTotal) || undefined}
                        step="0.01"
                        value={supplierTransactionInitialPaid}
                        onChange={(event) => setSupplierTransactionInitialPaid(event.target.value)}
                        className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Balance Amount (Rs.)</label>
                      <input
                        type="text"
                        readOnly
                        value={supplierTransactionTotal
                          && supplierTransactionInitialPaid !== ''
                          && Number.isFinite(Number(supplierTransactionTotal))
                          && Number.isFinite(Number(supplierTransactionInitialPaid))
                          ? Math.max(
                              Number(supplierTransactionTotal) - Number(supplierTransactionInitialPaid),
                              0
                            ).toLocaleString('en-IN')
                          : ''}
                        className="w-full rounded-lg border border-marine-800 bg-marine-950/60 p-2.5 text-sm font-semibold text-amber-300"
                      />
                    </div>
                  </>
                )}
                {!supplierTransactionEditTarget && (
                  <>
                    <div>
                      <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Initial Amount Paid (Rs.)</label>
                      <input
                        type="number"
                        min="0"
                        max={Number(supplierTransactionTotal) || undefined}
                        step="0.01"
                        value={supplierTransactionInitialPaid}
                        onChange={(event) => setSupplierTransactionInitialPaid(event.target.value)}
                        className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                        placeholder="0.00"
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Payment Method</label>
                      <select
                        value={supplierTransactionPaymentMethod}
                        onChange={(event) => setSupplierTransactionPaymentMethod(event.target.value)}
                        className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                      >
                        <option value="cash">Cash</option>
                        <option value="bank_transfer">Bank transfer</option>
                        <option value="upi">UPI</option>
                        <option value="cheque">Cheque</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                  </>
                )}
              </div>
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Notes</label>
                <textarea
                  value={supplierTransactionNotes}
                  onChange={(event) => setSupplierTransactionNotes(event.target.value)}
                  maxLength={500}
                  rows={3}
                  className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                  placeholder="Optional transaction details"
                />
              </div>
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowSupplierTransactionModal(false);
                    setSupplierTransactionEditTarget(null);
                  }}
                  className="flex-1 rounded-lg border border-marine-700 py-2.5 text-sm font-semibold text-slate-300 hover:bg-marine-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-500"
                >
                  {supplierTransactionEditTarget ? 'Update Transaction' : 'Save Transaction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedSupplierTransaction && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setSelectedSupplierTransaction(null)}
        >
          <div
            className="glass-panel-glow w-full max-w-md rounded-2xl border border-emerald-500/30 p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-xl font-bold text-white">Record Supplier Payment</h2>
            <p className="mt-1 text-xs text-slate-400">
              {selectedSupplierTransaction.supplierName}. Remaining balance Rs. {Number(selectedSupplierTransaction.balanceAmount || 0).toLocaleString('en-IN')}
            </p>
            {error && <div className="mt-4 rounded-lg border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300">{error}</div>}
            <form onSubmit={handleAddSupplierPayment} className="mt-5 space-y-4">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Payment Amount (Rs.) *</label>
                <input
                  type="number"
                  min="0.01"
                  max={Number(selectedSupplierTransaction.balanceAmount || 0)}
                  step="0.01"
                  required
                  value={supplierPaymentAmount}
                  onChange={(event) => setSupplierPaymentAmount(event.target.value)}
                  className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                  placeholder="0.00"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={supplierPaymentDate}
                    onChange={(event) => setSupplierPaymentDate(event.target.value)}
                    className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Payment Method</label>
                  <select
                    value={supplierPaymentMethod}
                    onChange={(event) => setSupplierPaymentMethod(event.target.value)}
                    className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank transfer</option>
                    <option value="upi">UPI</option>
                    <option value="cheque">Cheque</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-slate-400">Notes</label>
                <textarea
                  value={supplierPaymentNotes}
                  onChange={(event) => setSupplierPaymentNotes(event.target.value)}
                  maxLength={500}
                  rows={2}
                  className="w-full rounded-lg border border-marine-800 bg-marine-950 p-2.5 text-sm text-white"
                  placeholder="Optional payment notes"
                />
              </div>
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedSupplierTransaction(null)}
                  className="flex-1 rounded-lg border border-marine-700 py-2.5 text-sm font-semibold text-slate-300 hover:bg-marine-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
                >
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: INVENTORY, PURCHASES & SALES REPORT */}
      {showPurchaseReportModal && (() => {
        const selectedDate = reportDate || getDateInputValue();
        const getLocalDateStr = (rawDate) => (rawDate ? getDateInputValue(new Date(rawDate)) : '');

        const dayPurchases = purchases.filter((p) => getLocalDateStr(p.purchaseDate || p.createdAt) === selectedDate);
        const dayDeliveredOrders = orders.filter(
          (o) => o.status === 'delivered' && getLocalDateStr(o.deliveryDate || o.createdAt) === selectedDate
        );

        const afterPurchases = purchases.filter((p) => {
          const dStr = getLocalDateStr(p.purchaseDate || p.createdAt);
          return dStr && dStr > selectedDate;
        });
        const afterDeliveredOrders = orders.filter((o) => {
          if (o.status !== 'delivered') return false;
          const dStr = getLocalDateStr(o.deliveryDate || o.createdAt);
          return dStr && dStr > selectedDate;
        });

        const totalPurchasedQty = dayPurchases.reduce((sum, p) => sum + Number(p.quantity || 0), 0);
        const totalPurchasedSpend = dayPurchases.reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);

        let totalSoldQty = 0;
        let totalSoldRevenue = 0;
        const productStatsMap = new Map();

        const ensureEntry = (id, name, stock = 0, pending = 0) => {
          const key = id || name;
          if (!productStatsMap.has(key)) {
            productStatsMap.set(key, {
              key,
              name: name || 'Unknown Product',
              purchasedQty: 0,
              purchasedAmount: 0,
              soldQty: 0,
              soldAmount: 0,
              afterPurchasedQty: 0,
              afterSoldQty: 0,
              currentStock: Number(stock || 0),
              pendingStock: Number(pending || 0)
            });
          }
          return productStatsMap.get(key);
        };

        products.forEach((prod) => {
          ensureEntry(
            prod._id?.toString(),
            prod.name,
            prod.stock,
            prod.pendingDeliveryStock
          );
        });

        dayPurchases.forEach((pur) => {
          const key = pur.productId ? pur.productId.toString() : pur.productName;
          const entry = ensureEntry(key, pur.productName);
          entry.purchasedQty += Number(pur.quantity || 0);
          entry.purchasedAmount += Number(pur.totalAmount || 0);
        });

        dayDeliveredOrders.forEach((ord) => {
          (ord.products || []).forEach((item) => {
            const qty = Number(item.deliveredQuantity ?? item.quantity ?? 0);
            const amt = qty * Number(item.price || 0);
            totalSoldQty += qty;
            totalSoldRevenue += amt;
            const key = item.productId ? item.productId.toString() : item.name;
            const entry = ensureEntry(key, item.name);
            entry.soldQty += qty;
            entry.soldAmount += amt;
          });
        });

        afterPurchases.forEach((pur) => {
          const key = pur.productId ? pur.productId.toString() : pur.productName;
          const entry = ensureEntry(key, pur.productName);
          entry.afterPurchasedQty += Number(pur.quantity || 0);
        });

        afterDeliveredOrders.forEach((ord) => {
          (ord.products || []).forEach((item) => {
            const qty = Number(item.deliveredQuantity ?? item.quantity ?? 0);
            const key = item.productId ? item.productId.toString() : item.name;
            const entry = ensureEntry(key, item.name);
            entry.afterSoldQty += qty;
          });
        });

        const reportRows = Array.from(productStatsMap.values()).map((row) => {
          // Closing stock on selectedDate = current live stock - purchases after D + sold after D
          const closingStock = Math.max(0, row.currentStock - row.afterPurchasedQty + row.afterSoldQty);
          const openingStock = Math.max(0, closingStock - row.purchasedQty + row.soldQty);
          return {
            ...row,
            openingStock,
            closingStock
          };
        });

        const totalOpeningStock = reportRows.reduce((sum, r) => sum + r.openingStock, 0);
        const totalClosingStock = reportRows.reduce((sum, r) => sum + r.closingStock, 0);
        const totalCurrentStock = products.reduce((sum, p) => sum + Number(p.stock || 0), 0);

        const handleDownloadReportCsv = () => {
          const header = ['Date', 'Product', 'Opening Stock', 'Purchased Qty', 'Purchase Spend (Rs)', 'Sold Qty', 'Sales Revenue (Rs)', 'Closing Stock', 'Current Live Stock'];
          const csvRows = [
            header.join(','),
            ...reportRows.map((r) => [
              selectedDate,
              `"${String(r.name).replace(/"/g, '""')}"`,
              r.openingStock,
              r.purchasedQty,
              r.purchasedAmount.toFixed(2),
              r.soldQty,
              r.soldAmount.toFixed(2),
              r.closingStock,
              r.currentStock
            ].join(','))
          ];
          const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `daily-stock-purchase-sell-report_${selectedDate}.csv`;
          link.click();
          URL.revokeObjectURL(url);
        };

        const handleDownloadReportPdf = () => {
          const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
          const formatRs = (val) => `Rs. ${Number(val || 0).toLocaleString('en-IN')}`;

          doc.setFontSize(18);
          doc.setTextColor(15, 23, 42);
          doc.text('Daily Stock, Purchases & Sales Report', 14, 18);

          doc.setFontSize(10);
          doc.setTextColor(71, 85, 105);
          doc.text(`Vendor: ${user?.name || 'Vendor'}`, 14, 25);
          doc.text(`Report Date: ${selectedDate}`, 14, 30);
          doc.text(`Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`, 14, 35);

          autoTable(doc, {
            startY: 42,
            head: [['Summary', 'Value']],
            body: [
              ['Opening Stock -> Closing Stock', `${totalOpeningStock} -> ${totalClosingStock} (Live Today: ${totalCurrentStock} units)`],
              ['Purchases (Inward)', `+${totalPurchasedQty} units | Spend: ${formatRs(totalPurchasedSpend)} (${dayPurchases.length} bills)`],
              ['Sell / Delivered (Outward)', `${totalSoldQty} units | Revenue: ${formatRs(totalSoldRevenue)} (${dayDeliveredOrders.length} orders)`]
            ],
            theme: 'grid',
            headStyles: { fillColor: [14, 116, 144] },
            styles: { fontSize: 9 }
          });

          autoTable(doc, {
            startY: (doc.lastAutoTable?.finalY || 75) + 8,
            head: [['Product', 'Opening', 'Purchased (+)', 'Purchase Spend', 'Sold (-)', 'Sales Revenue', 'Closing', 'Live Stock']],
            body: reportRows.length > 0
              ? reportRows.map((r) => [
                  r.name || '-',
                  `${r.openingStock}`,
                  `+${r.purchasedQty}`,
                  formatRs(r.purchasedAmount),
                  `${r.soldQty}`,
                  formatRs(r.soldAmount),
                  `${r.closingStock}`,
                  `${r.currentStock}`
                ])
              : [['No products found.', '', '', '', '', '', '', '']],
            theme: 'striped',
            headStyles: { fillColor: [15, 118, 110] },
            styles: { fontSize: 8 }
          });

          doc.save(`daily-stock-purchase-sell-report_${selectedDate}.pdf`);
        };

        const todayStr = getDateInputValue();
        const yesterdayDate = new Date();
        yesterdayDate.setDate(yesterdayDate.getDate() - 1);
        const yesterdayStr = getDateInputValue(yesterdayDate);

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md"
            onClick={() => setShowPurchaseReportModal(false)}
          >
            <div
              className="w-full max-w-4xl max-h-[calc(100dvh_-_2rem)] overflow-y-auto glass-panel-glow rounded-2xl border border-sky-500/30 shadow-2xl p-6 space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-4 border-b border-marine-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/25">
                    <Boxes size={22} />
                  </div>
                  <div>
                    <h2 className="text-lg md:text-xl font-bold text-white">Daily Stock, Purchases &amp; Sales Report</h2>
                    <p className="text-xs text-slate-400 mt-0.5">Single-day breakdown of Opening Stock, Purchases (+), Sales (-), and Closing Stock.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPurchaseReportModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Close report"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Single Date Filter Controls */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 rounded-xl bg-marine-950/60 border border-marine-800 p-4">
                <div className="w-full sm:w-64">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Select Date</label>
                  <input
                    type="date"
                    max={todayStr}
                    value={selectedDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="w-full rounded-lg bg-marine-card border border-marine-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReportDate(todayStr)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                      selectedDate === todayStr
                        ? 'bg-sky-600 border-sky-500 text-white'
                        : 'bg-marine-card hover:bg-marine-800 border-marine-700 text-slate-300'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportDate(yesterdayStr)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                      selectedDate === yesterdayStr
                        ? 'bg-sky-600 border-sky-500 text-white'
                        : 'bg-marine-card hover:bg-marine-800 border-marine-700 text-slate-300'
                    }`}
                  >
                    Yesterday
                  </button>
                </div>
              </div>

              {/* 3 Summary Cards: Day's Stock / Purchases / Sell */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl bg-marine-card/60 border border-amber-500/20 p-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block">
                    Stock on {new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                  </span>
                  <div className="text-xl font-extrabold text-white mt-1">
                    {totalOpeningStock} <span className="text-xs font-normal text-slate-400">open</span> â†’ {totalClosingStock} <span className="text-xs font-normal text-slate-400">close</span>
                  </div>
                  <div className="text-xs text-slate-300 mt-1">
                    Live Stock Today: <span className="font-bold text-amber-300">{totalCurrentStock} units</span>
                  </div>
                </div>

                <div className="rounded-xl bg-marine-card/60 border border-sky-500/20 p-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400 block">Purchases (Inward)</span>
                  <div className="text-xl font-extrabold text-white mt-1">
                    +{totalPurchasedQty} <span className="text-xs font-normal text-slate-400">units</span>
                  </div>
                  <div className="text-xs text-slate-300 mt-1">
                    Spend: <span className="font-bold text-sky-300">Rs. {totalPurchasedSpend.toLocaleString('en-IN')}</span> ({dayPurchases.length} bills)
                  </div>
                </div>

                <div className="rounded-xl bg-marine-card/60 border border-emerald-500/20 p-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">Sell / Delivered (Outward)</span>
                  <div className="text-xl font-extrabold text-white mt-1">
                    {totalSoldQty} <span className="text-xs font-normal text-slate-400">units</span>
                  </div>
                  <div className="text-xs text-slate-300 mt-1">
                    Revenue: <span className="font-bold text-emerald-300">Rs. {totalSoldRevenue.toLocaleString('en-IN')}</span> ({dayDeliveredOrders.length} orders)
                  </div>
                </div>
              </div>

              {/* Product-wise Report Table */}
              <div className="rounded-xl border border-marine-800 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[740px] text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-marine-card text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-marine-800">
                        <th className="p-3.5">Product</th>
                        <th className="p-3.5 text-right">Opening Stock</th>
                        <th className="p-3.5 text-right">Purchased (+)</th>
                        <th className="p-3.5 text-right">Sold (-)</th>
                        <th className="p-3.5 text-right">Closing Stock</th>
                        <th className="p-3.5 text-right">Live Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-marine-800/40 text-sm">
                      {reportRows.map((row) => (
                        <tr key={row.key} className="hover:bg-marine-card/30">
                          <td className="p-3.5 font-semibold text-white">{row.name}</td>
                          <td className="p-3.5 text-right font-mono text-slate-300">{row.openingStock}</td>
                          <td className="p-3.5 text-right font-mono text-sky-400 font-bold">
                            +{row.purchasedQty}
                            {row.purchasedAmount > 0 && (
                              <span className="block text-[10px] font-normal text-slate-400">
                                Rs. {row.purchasedAmount.toLocaleString('en-IN')}
                              </span>
                            )}
                          </td>
                          <td className="p-3.5 text-right font-mono text-emerald-400 font-bold">
                            {row.soldQty}
                            {row.soldAmount > 0 && (
                              <span className="block text-[10px] font-normal text-slate-400">
                                Rs. {row.soldAmount.toLocaleString('en-IN')}
                              </span>
                            )}
                          </td>
                          <td className="p-3.5 text-right font-mono text-amber-300 font-bold">{row.closingStock}</td>
                          <td className="p-3.5 text-right font-mono text-white font-semibold">{row.currentStock}</td>
                        </tr>
                      ))}
                      {reportRows.length === 0 && (
                        <tr>
                          <td colSpan="6" className="p-6 text-center text-slate-500 text-xs">
                            No products found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleDownloadReportPdf}
                  className="flex-1 min-w-[150px] py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-semibold text-sm cursor-pointer transition-colors inline-flex items-center justify-center gap-2"
                >
                  <Download size={16} />
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={handleDownloadReportCsv}
                  className="flex-1 min-w-[150px] py-2.5 border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 rounded-lg font-semibold text-sm cursor-pointer transition-colors inline-flex items-center justify-center gap-2"
                >
                  <Download size={16} />
                  Download CSV
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 min-w-[130px] py-2.5 border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 rounded-lg font-semibold text-sm cursor-pointer transition-colors"
                >
                  Print Report
                </button>
                <button
                  type="button"
                  onClick={() => setShowPurchaseReportModal(false)}
                  className="flex-1 min-w-[110px] py-2.5 bg-marine-card hover:bg-marine-800 border border-marine-700 text-white font-semibold text-sm rounded-lg cursor-pointer transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: LINK CUSTOMER */}
      {showCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="w-full max-w-md max-h-[calc(100dvh_-_2rem)] overflow-y-auto glass-panel-glow rounded-2xl p-6 border border-sky-500/30">
            <h2 className="text-xl font-bold text-white mb-2">Link Customer</h2>
            <p className="text-xs text-slate-400 mb-4">Enter a user phone number to connect them to your water supply channel.</p>
            {error && (
              <div className="p-3 mb-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {error}
              </div>
            )}
            <form onSubmit={handleAddCustomer} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Mobile Number</label>
                <input
                  type="tel"
                  required
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="e.g. 9876543210"
                  maxLength={10}
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              {showNewCustFields && (
                <div className="space-y-4 border-t border-marine-850 pt-4 mt-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase mb-2 text-sky-400 font-mono">Customer Name</label>
                    <input
                      type="text"
                      required
                      value={custName}
                      onChange={(e) => setCustName(e.target.value)}
                      placeholder="John Doe"
                      className="w-full bg-marine-950 border border-sky-850 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase mb-2 text-sky-400 font-mono">Delivery Address (Optional)</label>
                    <input
                      type="text"
                      value={custAddress}
                      onChange={(e) => setCustAddress(e.target.value)}
                      placeholder="Door No, Street Name, City"
                      className="w-full bg-marine-950 border border-sky-850 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setSuccess('');
                    setShowCustomerModal(false);
                    setShowNewCustFields(false);
                    setCustPhone('');
                    setCustName('');
                    setCustAddress('');
                  }}
                  className="flex-1 py-2.5 border border-marine-850 rounded-lg text-slate-400 font-semibold text-sm hover:bg-marine-card cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm rounded-lg cursor-pointer"
                >
                  {showNewCustFields ? 'Register & Link' : 'Validate & Connect'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: LOG DELIVERY */}
      {showOrderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="w-full max-w-md max-h-[calc(100dvh_-_2rem)] overflow-y-auto glass-panel-glow rounded-2xl p-6 border border-sky-500/30">
            <h2 className="text-xl font-bold text-white mb-4">Log Delivery Dispatch</h2>
            {error && (
              <div className="p-3 mb-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {error}
              </div>
            )}
            <form onSubmit={handleAddOrder} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Select Customer</label>
                <select
                  required
                  value={selectedCustId}
                  onChange={(e) => setSelectedCustId(e.target.value)}
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                >
                  <option value="">-- Choose Customer --</option>
                  {customers.map((c) => (
                    <option key={c.relationId} value={c.customerId}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Select Product</label>
                <select
                  required
                  value={selectedProdId}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                >
                  <option value="">-- Choose Product --</option>
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} (Rs. {p.price})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Quantity</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={orderQty}
                    onChange={(e) => {
                      setOrderQty(e.target.value);
                      setBottlesDelivered(e.target.value);
                    }}
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Delivered</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={bottlesDelivered}
                    onChange={(e) => setBottlesDelivered(e.target.value)}
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Returned</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={bottlesReturned}
                    onChange={(e) => setBottlesReturned(e.target.value)}
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setError(''); setSuccess(''); setShowOrderModal(false); }}
                  className="flex-1 py-2.5 border border-marine-850 rounded-lg text-slate-400 font-semibold text-sm hover:bg-marine-card cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm rounded-lg cursor-pointer"
                >
                  Log Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: COLLECT PAYMENT */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="w-full max-w-md max-h-[calc(100dvh_-_2rem)] overflow-y-auto glass-panel-glow rounded-2xl p-6 border border-sky-500/30">
            <h2 className="text-xl font-bold text-white mb-4">Record Payment</h2>
            {error && (
              <div className="p-3 mb-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleAddPayment} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">
                  Select Customer
                </label>
                <select
                  required
                  value={payCustId}
                  onChange={(e) => setPayCustId(e.target.value)}
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                >
                  <option value="">-- Choose Customer --</option>
                  {customers.map((c) => (
                    <option key={c.relationId} value={c.customerId}>
                      {c.name} ({c.phone}) - Balance: Rs. {c.balance}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Amount (Rs)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="e.g. 500"
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Mode</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                  >
                    <option value="cash">Cash</option>
                    <option value="online">Online (UPI)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Notes / Ref Number</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Txn ID, Month bill, etc."
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setSuccess('');
                    setShowPaymentModal(false);
                  }}
                  className="flex-1 py-2.5 border border-marine-850 rounded-lg text-slate-400 font-semibold text-sm hover:bg-marine-card cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm rounded-lg cursor-pointer"
                >
                  Done
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showBalanceModal && selectedCustomerForBalance && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="w-full max-w-md glass-panel-glow rounded-2xl p-6 border border-sky-500/30">
            <h2 className="text-xl font-bold text-white mb-2">Adjust Customer Balance</h2>
            <p className="text-xs text-slate-400 mb-4">
              Set the ledger balance for {selectedCustomerForBalance.name}. This does not create a payment or change the security deposit.
            </p>
            {error && (
              <div className="p-3 mb-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {error}
              </div>
            )}
            <form onSubmit={handleSubmitCustomerBalance} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Balance (Rs)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={customerBalanceInput}
                  onChange={(event) => setCustomerBalanceInput(event.target.value)}
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowBalanceModal(false);
                    setSelectedCustomerForBalance(null);
                    setError('');
                  }}
                  className="flex-1 py-2.5 border border-marine-850 rounded-lg text-slate-400 font-semibold text-sm hover:bg-marine-card cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm rounded-lg cursor-pointer disabled:opacity-50"
                >
                  Save Balance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: COMPLETE DELIVERY REQUEST */}
      {showProcessReqModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="w-full max-w-md max-h-[calc(100dvh_-_2rem)] overflow-y-auto glass-panel-glow rounded-2xl p-6 border border-sky-500/30 animate-scale-up">
            <h2 className="text-xl font-bold text-white mb-2">Complete Delivery Request</h2>
            <p className="text-xs text-slate-400 mb-4">
              Review and record the delivery details for <strong>{processingOrder?.customerId?.name}</strong>.
            </p>
            {reqError && (
              <div className="p-3 mb-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {reqError}
              </div>
            )}
            <form onSubmit={handleConfirmProcessReq} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">
                  Number of bottles delivered
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  value={reqBottlesDelivered}
                  onChange={(e) => {
                    setReqBottlesDelivered(e.target.value);
                    if (Number(e.target.value) < reqTotalQty) {
                      setReqError(`Delivered bottles cannot be less than the product quantity (${reqTotalQty}).`);
                    } else {
                      setReqError('');
                    }
                  }}
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Product quantity requested: {reqTotalQty} bottle{reqTotalQty !== 1 ? 's' : ''}.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">
                  Number of empty bottles returned
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  value={reqBottlesReturned}
                  onChange={(e) => setReqBottlesReturned(e.target.value)}
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">
                  Payment Status
                </label>
                <select
                  value={reqPaymentMethod}
                  onChange={(e) => setReqPaymentMethod(e.target.value)}
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                >
                  <option value="due">Due (Pay Later)</option>
                  <option value="cash">Cash (Paid Instantly)</option>
                </select>
                <span className="text-[10px] text-slate-500 mt-1 block">
                  {reqPaymentMethod === 'due'
                    ? `Rs. ${processingOrder?.totalAmount || 0} will be added to customer balance.`
                    : `A cash payment will be recorded immediately.`}
                </span>
              </div>

              {reqPaymentMethod === 'cash' && (
                <div className="space-y-3 pt-2">
                  <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">
                    Cash Amount Collected (Rs)
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={reqPaymentAmount}
                    onChange={(e) => setReqPaymentAmount(e.target.value)}
                    className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Prefilled with total amount of Rs. {processingOrder?.totalAmount || 0}. Adjust if partial payment was made.
                  </span>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setReqError('');
                    setShowProcessReqModal(false);
                    setProcessingOrder(null);
                  }}
                  className="flex-1 py-2.5 border border-marine-850 rounded-lg text-slate-400 font-semibold text-sm hover:bg-marine-card cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm rounded-lg cursor-pointer"
                >
                  Confirm Delivery
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CUSTOM CUSTOMER PRICING */}
      {showCustomPriceModal && selectedCustomerForPricing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="w-full max-w-lg max-h-[calc(100dvh_-_2rem)] overflow-y-auto glass-panel-glow rounded-2xl p-6 border border-amber-500/30 animate-scale-up">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Tag className="text-amber-400" size={20} />
                  Special Pricing: {selectedCustomerForPricing.name}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Phone: <span className="text-slate-300 font-mono">{selectedCustomerForPricing.phone}</span>
                </p>
              </div>
              <button
                onClick={() => { setShowCustomPriceModal(false); setSelectedCustomerForPricing(null); }}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-marine-800 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3 mb-4 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 leading-relaxed">
              Set custom selling prices for this specific customer. Any item left blank or empty will automatically use your standard catalog price.
            </div>

            {error && (
              <div className="p-3 mb-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleSaveCustomPrices} className="space-y-4">
              <div className="divide-y divide-marine-800/60 border border-marine-800 rounded-xl overflow-hidden bg-marine-950/60">
                {products.map((prod) => {
                  const currentCustomVal = customerCustomPrices[prod._id] !== undefined ? customerCustomPrices[prod._id] : '';
                  const hasCustom = currentCustomVal !== '' && !isNaN(Number(currentCustomVal));
                  const effectiveSellPrice = hasCustom ? Number(currentCustomVal) : Number(prod.price || 0);
                  const purchaseCost = Number(prod.purchasePrice || 0);
                  const marginPerUnit = effectiveSellPrice - purchaseCost;
                  const marginPercent = effectiveSellPrice > 0 ? ((marginPerUnit / effectiveSellPrice) * 100).toFixed(0) : 0;

                  return (
                    <div key={prod._id} className="p-3.5 space-y-2 hover:bg-marine-900/30 transition-colors">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-sm font-bold text-white">{prod.name}</div>
                          <div className="text-xs text-slate-400">
                            Std. Price: <span className="text-slate-200 font-semibold">Rs. {prod.price}</span>
                            {purchaseCost > 0 && (
                              <span className="ml-2 text-slate-400">| Cost: <span className="text-amber-300">Rs. {purchaseCost}</span></span>
                            )}
                          </div>
                        </div>
                        <div className="w-32">
                          <label className="block text-[10px] uppercase font-semibold text-slate-400 mb-1">
                            Custom Price (Rs)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder={`Std: ${prod.price}`}
                            value={currentCustomVal}
                            onChange={(e) => {
                              const val = e.target.value;
                              setCustomerCustomPrices((prev) => ({
                                ...prev,
                                [prod._id]: val
                              }));
                            }}
                            className={`w-full bg-marine-900 border rounded-lg p-2 text-sm text-white focus:outline-none ${
                              hasCustom ? 'border-amber-500/60 bg-amber-950/20 text-amber-200' : 'border-marine-800 focus:border-sky-500'
                            }`}
                          />
                        </div>
                      </div>

                      {hasCustom && (
                        <div className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded bg-marine-900/50 border border-marine-800/50">
                          <span className="text-amber-400 font-medium">Custom Rate Active: Rs. {effectiveSellPrice}</span>
                          <span className={`font-semibold ${marginPerUnit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            Profit: Rs. {marginPerUnit.toFixed(1)} ({marginPercent}%)
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
                {products.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No products found. Add products in the Product Catalog first.
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCustomPriceModal(false);
                    setSelectedCustomerForPricing(null);
                  }}
                  className="flex-1 py-2.5 border border-marine-850 rounded-lg text-slate-400 font-semibold text-sm hover:bg-marine-card cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={products.length === 0}
                  className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-500 text-white font-semibold text-sm rounded-lg cursor-pointer transition-colors shadow-md shadow-amber-950/30 disabled:opacity-50"
                >
                  Save Custom Rates
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PRODUCT-SPECIFIC CUSTOM PRICING */}
      {showProductCustomPriceModal && selectedProdForCustomPricing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="w-full max-w-lg max-h-[calc(100dvh_-_2rem)] overflow-y-auto glass-panel-glow rounded-2xl p-6 border border-amber-500/30 animate-scale-up">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b border-marine-800">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-400">
                  <Tag size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Set Customer Special Price</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Product: <span className="text-white font-semibold">{selectedProdForCustomPricing.name}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowProductCustomPriceModal(false);
                  setSelectedProdForCustomPricing(null);
                }}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-marine-800 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Product Price Reference Card */}
            <div className="grid grid-cols-2 gap-3 my-4 p-3 rounded-xl bg-marine-950/60 border border-marine-800 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">Standard Retail Price</span>
                <span className="text-base font-extrabold text-emerald-400">Rs. {selectedProdForCustomPricing.price}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">Purchase Cost (COGS)</span>
                <span className="text-base font-extrabold text-amber-400">Rs. {selectedProdForCustomPricing.purchasePrice || 0}</span>
              </div>
            </div>

            {/* Alerts */}
            {prodCustomPriceError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex justify-between items-center">
                <span>{prodCustomPriceError}</span>
                <button onClick={() => setProdCustomPriceError('')} className="p-1 hover:text-white cursor-pointer"><X size={14} /></button>
              </div>
            )}
            {prodCustomPriceSuccess && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex justify-between items-center">
                <span>{prodCustomPriceSuccess}</span>
                <button onClick={() => setProdCustomPriceSuccess('')} className="p-1 hover:text-white cursor-pointer"><X size={14} /></button>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSaveProductCustomPrice} className="space-y-4">
              {/* Field 1: Customer selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  1. Select Customer <span className="text-rose-400">*</span>
                </label>
                <select
                  required
                  value={selectedCustForProdPricing}
                  onChange={(e) => handleSelectCustomerForProdPricing(e.target.value)}
                  className="w-full rounded-xl bg-marine-900 border border-marine-800 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-500 cursor-pointer"
                >
                  <option value="">-- Choose a Customer ({customers.length} available) --</option>
                  {customers.map((c) => {
                    const cid = c.customerId || c._id;
                    const pidStr = selectedProdForCustomPricing._id.toString();
                    const hasSpecial = (c.customPrices || []).some(
                      (cp) => (cp.productId?._id ? cp.productId._id.toString() : (cp.productId ? cp.productId.toString() : '')) === pidStr
                    );
                    return (
                      <option key={cid} value={cid}>
                        {c.name} ({c.phone}){hasSpecial ? ' â€” Special Rate Active' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Field 2: Custom Selling Price */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  2. Special Selling Price for this Customer (Rs.) <span className="text-rose-400">*</span>
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  required
                  value={custProdPriceInput}
                  onChange={(e) => setCustProdPriceInput(e.target.value)}
                  placeholder={`Standard price is Rs. ${selectedProdForCustomPricing.price}`}
                  className="w-full rounded-xl bg-marine-900 border border-marine-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Only this selected customer will see this price in their account. Other customers will see the standard Rs. {selectedProdForCustomPricing.price}.
                </p>
              </div>

              {/* Live Profit Preview */}
              {custProdPriceInput !== '' && !isNaN(Number(custProdPriceInput)) && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs space-y-1">
                  <div className="flex justify-between items-center text-amber-300 font-bold">
                    <span>Profit per unit:</span>
                    <span>
                      Rs. {(Number(custProdPriceInput) - Number(selectedProdForCustomPricing.purchasePrice || 0)).toFixed(1)}
                      {' '}({Number(custProdPriceInput) > 0 ? (((Number(custProdPriceInput) - Number(selectedProdForCustomPricing.purchasePrice || 0)) / Number(custProdPriceInput)) * 100).toFixed(0) : 0}% margin)
                    </span>
                  </div>
                  {Number(custProdPriceInput) < Number(selectedProdForCustomPricing.purchasePrice || 0) && (
                    <p className="text-rose-400 text-[11px] font-semibold">
                      Warning: Selling price is below your purchase cost (Rs. {selectedProdForCustomPricing.purchasePrice || 0}).
                    </p>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowProductCustomPriceModal(false);
                    setSelectedProdForCustomPricing(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-marine-900/40 hover:bg-marine-800 border border-marine-800 transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={prodCustomPriceLoading || !selectedCustForProdPricing || custProdPriceInput === ''}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-500 border border-amber-500 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-md shadow-amber-950/40"
                >
                  {prodCustomPriceLoading ? 'Savingâ€¦' : 'Save Special Price'}
                </button>
              </div>
            </form>

            {/* Existing Customers with Special Rates for this product */}
            <div className="mt-6 pt-5 border-t border-marine-800/80">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
                Active Special Rates for {selectedProdForCustomPricing.name}
              </h3>
              {(() => {
                const pidStr = selectedProdForCustomPricing._id.toString();
                const activeList = (customers || []).filter((c) =>
                  (c.customPrices || []).some(
                    (cp) => (cp.productId?._id ? cp.productId._id.toString() : (cp.productId ? cp.productId.toString() : '')) === pidStr
                  )
                ).map((c) => {
                  const cp = (c.customPrices || []).find(
                    (x) => (x.productId?._id ? x.productId._id.toString() : (x.productId ? x.productId.toString() : '')) === pidStr
                  );
                  return {
                    customerId: c.customerId || c._id,
                    name: c.name,
                    phone: c.phone,
                    price: cp ? cp.price : 0
                  };
                });

                if (activeList.length === 0) {
                  return (
                    <p className="text-xs text-slate-500 italic p-3 rounded-xl bg-marine-950/40 border border-marine-800/60">
                      No customer-specific rates set yet. All customers see standard catalog price (Rs. {selectedProdForCustomPricing.price}).
                    </p>
                  );
                }

                return (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {activeList.map((item) => (
                      <div
                        key={item.customerId}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-marine-950/50 border border-marine-800/70 text-xs"
                      >
                        <div>
                          <span className="font-bold text-white">{item.name}</span>
                          <span className="text-slate-400 ml-2 font-mono text-[11px]">({item.phone})</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-extrabold text-amber-400 text-sm">Rs. {item.price}</span>
                          <button
                            type="button"
                            disabled={prodCustomPriceLoading}
                            onClick={() => handleRemoveProductCustomPrice(item.customerId)}
                            className="px-2 py-1 rounded-lg text-[10px] font-semibold text-rose-400 hover:text-white bg-rose-500/10 hover:bg-rose-600 border border-rose-500/20 transition-all cursor-pointer"
                            title="Revert this customer to standard price"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REPORT DAMAGED / LOST JAR */}
      {showDamageJarModal && selectedCustForDamage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="w-full max-w-md max-h-[calc(100dvh_-_2rem)] overflow-y-auto glass-panel-glow rounded-2xl p-6 border border-rose-500/30 animate-scale-up">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <AlertTriangle className="text-rose-400" size={20} />
                  Report Broken / Lost Jar
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Customer: <span className="text-white font-semibold">{selectedCustForDamage.name}</span> ({selectedCustForDamage.phone})
                </p>
              </div>
              <button
                onClick={() => { setShowDamageJarModal(false); setSelectedCustForDamage(null); }}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-marine-800 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3 mb-4 rounded-lg bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300 leading-relaxed">
              Writing off a broken or lost jar reduces the customer's pending jars. You can add a penalty / replacement fee to be charged to the customer.
            </div>

            {error && (
              <div className="p-3 mb-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmitDamage} className="space-y-4">
              <div className="p-3 rounded-lg bg-marine-950/60 border border-marine-800 text-xs flex justify-between items-center">
                <span className="text-slate-400">Total Pending Jars with Customer:</span>
                <span className="font-bold text-teal-400 text-sm">{selectedCustForDamage.bottlesOutstanding} Jars</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Number of Jars Damaged / Lost</label>
                <input
                  type="number"
                  min="1"
                  max={selectedCustForDamage.bottlesOutstanding}
                  required
                  value={damageJarCount}
                  onChange={(e) => setDamageJarCount(e.target.value)}
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">
                  Damage / Penalty Fee to Charge (Rs)
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={damagePenaltyAmount}
                  onChange={(e) => setDamagePenaltyAmount(e.target.value)}
                  placeholder="e.g. 150 (enter 0 to waive fee)"
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-rose-500"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  This penalty amount will be added to the customer's unpaid balance.
                </span>
              </div>

              {Number(selectedCustForDamage.securityDeposit || 0) > 0 && (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={damageDeductDeposit}
                      onChange={(e) => setDamageDeductDeposit(e.target.checked)}
                      className="w-4 h-4 rounded text-amber-600 bg-marine-900 border-marine-700"
                    />
                    <span className="text-xs text-amber-200">
                      Deduct penalty from held Security Deposit (Rs. {selectedCustForDamage.securityDeposit}) instead of adding to bill
                    </span>
                  </label>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Reason / Note</label>
                <input
                  type="text"
                  value={damageNotes}
                  onChange={(e) => setDamageNotes(e.target.value)}
                  placeholder="e.g. Broken jar base, damaged on site"
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowDamageJarModal(false);
                    setSelectedCustForDamage(null);
                  }}
                  className="flex-1 py-2.5 border border-marine-850 rounded-lg text-slate-400 font-semibold text-sm hover:bg-marine-card cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm rounded-lg cursor-pointer transition-colors shadow-md shadow-rose-950/30"
                >
                  Write Off &amp; Apply Penalty
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REFUND SECURITY DEPOSIT */}
      {showRefundDepositModal && selectedCustForDamage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="w-full max-w-md max-h-[calc(100dvh_-_2rem)] overflow-y-auto glass-panel-glow rounded-2xl p-6 border border-sky-500/30 animate-scale-up">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <IndianRupee className="text-sky-400" size={20} />
                  Refund Security Deposit
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Customer: <span className="text-white font-semibold">{selectedCustForDamage.name}</span>
                </p>
              </div>
              <button
                onClick={() => { setShowRefundDepositModal(false); setSelectedCustForDamage(null); }}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-marine-800 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3 mb-4 rounded-lg bg-sky-500/10 border border-sky-500/20 text-xs text-sky-300 leading-relaxed">
              Process refund for the customer's returnable jar deposit when they return containers or close their account.
            </div>

            {error && (
              <div className="p-3 mb-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmitRefund} className="space-y-4">
              <div className="p-3 rounded-lg bg-marine-950/60 border border-marine-800 text-xs flex justify-between items-center">
                <span className="text-slate-400">Total Deposit Held:</span>
                <span className="font-bold text-amber-400 text-sm">Rs. {selectedCustForDamage.securityDeposit || 0}</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Refund Amount (Rs)</label>
                <input
                  type="number"
                  min="1"
                  max={selectedCustForDamage.securityDeposit || 0}
                  step="any"
                  required
                  value={refundDepositAmount}
                  onChange={(e) => setRefundDepositAmount(e.target.value)}
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              {Number(selectedCustForDamage.balance || 0) > 0 && (
                <div className="p-3 rounded-lg bg-marine-950/60 border border-marine-800">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={refundAdjustBalance}
                      onChange={(e) => setRefundAdjustBalance(e.target.checked)}
                      className="w-4 h-4 rounded text-sky-600 bg-marine-900 border-marine-700"
                    />
                    <span className="text-xs text-slate-300">
                      Adjust refund against customer's pending unpaid bill of Rs. {selectedCustForDamage.balance}
                    </span>
                  </label>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase mb-2">Note / Transaction Details</label>
                <input
                  type="text"
                  value={refundNotes}
                  onChange={(e) => setRefundNotes(e.target.value)}
                  placeholder="e.g. Returned all jars, refunded via Cash / UPI"
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowRefundDepositModal(false);
                    setSelectedCustForDamage(null);
                  }}
                  className="flex-1 py-2.5 border border-marine-850 rounded-lg text-slate-400 font-semibold text-sm hover:bg-marine-card cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm rounded-lg cursor-pointer transition-colors shadow-md shadow-sky-950/30"
                >
                  Process Refund
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showExpenseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="expense-modal-title"
            className="w-full max-w-md max-h-[calc(100dvh_-_2rem)] overflow-y-auto glass-panel-glow rounded-2xl p-6 border border-rose-500/30 animate-scale-up"
          >
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <h2 id="expense-modal-title" className="text-xl font-bold text-white">Record Expense</h2>
                <p className="text-xs text-slate-400 mt-1">Add an operating expense to this period&apos;s net profit.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                disabled={expenseSaving}
                aria-label="Close expense form"
                className="rounded-lg p-1 text-slate-400 hover:bg-marine-800 hover:text-white cursor-pointer disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            {expenseError && (
              <div role="alert" className="p-3 mb-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs">
                {expenseError}
              </div>
            )}

            <form onSubmit={handleRecordExpense} className="space-y-4 mt-4">
              <div>
                <label htmlFor="expense-type" className="block text-xs font-semibold text-slate-400 uppercase mb-2">Expense Type</label>
                <select
                  id="expense-type"
                  required
                  value={expenseType}
                  onChange={(event) => setExpenseType(event.target.value)}
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-rose-500"
                >
                  {EXPENSE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
              </div>

              <div>
                <label htmlFor="expense-name" className="block text-xs font-semibold text-slate-400 uppercase mb-2">Name / Details</label>
                <input
                  id="expense-name"
                  type="text"
                  required
                  maxLength="120"
                  value={expenseName}
                  onChange={(event) => setExpenseName(event.target.value)}
                  placeholder="e.g. Delivery vehicle fuel"
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label htmlFor="expense-amount" className="block text-xs font-semibold text-slate-400 uppercase mb-2">Amount (Rs.)</label>
                <input
                  id="expense-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={expenseAmount}
                  onChange={(event) => setExpenseAmount(event.target.value)}
                  placeholder="0.00"
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label htmlFor="expense-date" className="block text-xs font-semibold text-slate-400 uppercase mb-2">Date</label>
                <input
                  id="expense-date"
                  type="date"
                  required
                  value={expenseDate}
                  onChange={(event) => setExpenseDate(event.target.value)}
                  className="w-full bg-marine-950 border border-marine-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  disabled={expenseSaving}
                  className="flex-1 py-2.5 border border-marine-850 rounded-lg text-slate-400 font-semibold text-sm hover:bg-marine-card cursor-pointer disabled:opacity-50"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={expenseSaving}
                  className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm rounded-lg cursor-pointer transition-colors disabled:opacity-50"
                >
                  {expenseSaving ? 'Savingâ€¦' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default VendorDashboard;
