import { useCallback, useEffect, useState } from 'react';
import {
  Banknote, CheckCircle, ChevronRight, Clock, LogOut, MapPin, Menu, Package,
  PackageCheck, Phone, QrCode, RefreshCw, Truck, Wallet, X
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../context/AuthContext';
import ThemeToggle from '../components/ThemeToggle';

const formatMoney = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})}`;

const AgentDashboard = () => {
  const { user, logout, authFetch } = useAuth();
  const [dashboard, setDashboard] = useState({
    vendor: null,
    orders: [],
    stats: {},
    settlements: []
  });
  const [activeTab, setActiveTab] = useState('deliveries');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [deliveryForms, setDeliveryForms] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingOrderId, setSavingOrderId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadDashboard = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError('');
    try {
      const firstPage = await authFetch('/agent/dashboard?page=1&limit=100');
      if (!firstPage.success) {
        setError(firstPage.message || 'Failed to load your delivery board.');
        return;
      }

      const totalPages = Math.max(1, firstPage.pagination?.totalPages || 1);
      const otherPages = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, index) =>
          authFetch(`/agent/dashboard?page=${index + 2}&limit=100`))
      );
      if (otherPages.some((page) => !page.success)) {
        setError('Could not load every open delivery. Please refresh and try again.');
        return;
      }

      setDashboard({
        ...firstPage.data,
        orders: [firstPage, ...otherPages].flatMap((page) => page.data.orders || [])
      });
    } catch {
      setError('Network request failed while loading your delivery board.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadDashboard();
    });
    return () => {
      active = false;
    };
  }, [loadDashboard]);

  const updateDeliveryForm = (orderId, updates) => {
    setDeliveryForms((current) => ({
      ...current,
      [orderId]: {
        ...current[orderId],
        ...updates
      }
    }));
  };

  const handleClaim = async (order) => {
    setError('');
    setSuccess('');
    setSavingOrderId(order._id);
    try {
      const result = await authFetch(`/agent/orders/${order._id}/claim`, { method: 'PUT' });
      if (!result.success) {
        setError(result.message || 'This delivery could not be claimed.');
        await loadDashboard(false);
        return;
      }
      setSuccess(`Delivery #${order._id.slice(-6)} is now yours.`);
      await loadDashboard(false);
    } catch {
      setError('Network request failed while claiming the delivery.');
    } finally {
      setSavingOrderId('');
    }
  };

  const handleRelease = async (order) => {
    setError('');
    setSuccess('');
    setSavingOrderId(order._id);
    try {
      const result = await authFetch(`/agent/orders/${order._id}/release`, { method: 'PUT' });
      if (!result.success) {
        setError(result.message || 'This delivery could not be released.');
        return;
      }
      setSuccess(`Delivery #${order._id.slice(-6)} is back in the shared board.`);
      await loadDashboard(false);
    } catch {
      setError('Network request failed while releasing the delivery.');
    } finally {
      setSavingOrderId('');
    }
  };

  const handleCompleteDelivery = async (order) => {
    const form = deliveryForms[order._id] || {};
    const products = order.products.map((product) => ({
      productId: product.productId,
      deliveredQuantity: Number(form.products?.[product.productId] ?? product.requestedQuantity ?? product.quantity)
    }));
    const amountCollected = Number(form.cashCollected || 0);
    const paymentMethod = form.paymentMethod || 'cash';
    const customer = order.customerId || {};
    const advanceAmount = Number(
      customer.advanceAmount ||
      (Number(customer.balance || 0) < 0 ? Math.abs(Number(customer.balance)) : 0)
    );

    if (!Number.isFinite(amountCollected) || amountCollected < 0) {
      setError('Amount collected must be a valid non-negative amount.');
      return;
    }
    if (paymentMethod === 'advance' && advanceAmount <= 0) {
      setError('This customer has no advance balance to adjust.');
      return;
    }
    if (paymentMethod === 'online' && !dashboard.vendor?.upiId) {
      setError('The vendor has not configured a UPI ID.');
      return;
    }

    setError('');
    setSuccess('');
    setSavingOrderId(order._id);
    try {
      const payload = {
        status: 'delivered',
        products,
        bottlesReturned: Number(form.bottlesReturned ?? order.bottlesReturned ?? 0),
        cashCollected: amountCollected,
        paymentMethod: paymentMethod === 'advance' ? 'due' : paymentMethod
      };
      if (form.deliveryNotes && form.deliveryNotes.trim()) {
        payload.deliveryNotes = form.deliveryNotes.trim();
      }
      const result = await authFetch(`/orders/${order._id}/status`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      if (!result.success) {
        setError(result.message || 'Could not complete this delivery.');
        return;
      }
      setSuccess(`Delivery #${order._id.slice(-6)} completed. Stock and customer balance have been updated.`);
      setDeliveryForms((current) => {
        const next = { ...current };
        delete next[order._id];
        return next;
      });
      setSelectedOrderId(null);
      await loadDashboard(false);
    } catch {
      setError('Network request failed while completing the delivery.');
    } finally {
      setSavingOrderId('');
    }
  };

  const stats = dashboard.stats || {};
  const currentAgentId = (user?.id || user?._id)?.toString();
  const navigation = [
    { id: 'deliveries', label: 'Delivery board', icon: Truck },
    { id: 'todayDelivered', label: 'Today Delivered', icon: PackageCheck },
    { id: 'collections', label: 'Cash collection', icon: Wallet }
  ];

  return (
    <div className="min-h-dvh bg-marine-950 text-slate-100 lg:flex">
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:sticky lg:top-0 lg:h-dvh lg:shrink-0 border-r border-marine-800 bg-marine-sidebar">
        <div className="p-6 border-b border-marine-800">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-cyan-500/10 p-2.5 text-cyan-300"><Truck size={22} /></div>
            <div>
              <p className="font-bold tracking-tight">H2O Delivery</p>
              <p className="text-xs text-slate-500">{dashboard.vendor?.name || 'Agent workspace'}</p>
            </div>
          </div>
        </div>
        <nav className="p-4 space-y-2 flex-1 overflow-y-auto">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => { setActiveTab(id); setError(''); setSuccess(''); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${
                activeTab === id
                  ? 'bg-sky-600 text-white shadow-lg shadow-sky-950/30'
                  : 'text-slate-400 hover:bg-marine-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon size={18} />
              {label}
              {id === 'todayDelivered' && Number(stats.completedToday) > 0 && (
                <span className="ml-auto rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-400">
                  {stats.completedToday}
                </span>
              )}
              {id === 'collections' && Number(stats.pendingCash) > 0 && (
                <span className="ml-auto w-2 h-2 rounded-full bg-amber-400" />
              )}
            </button>
          ))}
        </nav>
        <div className="mt-auto p-4 border-t border-marine-800">
          {/* Light/Dark Mode toggle button above refresh, name & logout */}
          <ThemeToggle className="mb-3" />

          <button
            onClick={() => loadDashboard()}
            disabled={loading}
            className="w-full mb-2 flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-marine-700 text-xs font-semibold text-slate-300 hover:bg-marine-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-50 cursor-pointer transition-colors"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>

          <div className="px-3 py-2 mb-2 rounded-lg bg-marine-850/40 dark:bg-slate-900/60 border border-marine-800/60 dark:border-white/5">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{user?.name || 'Delivery agent'}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user?.phone}</p>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-slate-400 hover:bg-rose-500/10 hover:text-rose-300"
          >
            <LogOut size={17} />
            Sign out
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 border-b border-marine-800 bg-marine-950/90 backdrop-blur-xl">
          <div className="max-w-7xl mx-auto px-4 md:px-7 py-4 flex items-center gap-3">
            <div className="lg:hidden rounded-lg bg-cyan-500/10 p-2 text-cyan-300"><Truck size={20} /></div>
            <div className="min-w-0 flex-1">
              <h1 className="font-bold text-lg">
                {activeTab === 'deliveries'
                  ? 'Shared delivery board'
                  : activeTab === 'todayDelivered'
                    ? 'Today Delivered'
                    : 'Cash collection'}
              </h1>
              <p className="text-xs text-slate-500 truncate mt-0.5">Welcome, {user?.name || 'Delivery agent'}</p>
              {dashboard.vendor?.name && (
                <p className="text-xs font-medium text-sky-600 truncate">Vendor: {dashboard.vendor.name}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="lg:hidden rounded-lg border border-marine-700 p-2 text-slate-300 hover:bg-marine-800"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="agent-mobile-navigation"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
          {mobileMenuOpen && (
            <nav id="agent-mobile-navigation" className="lg:hidden flex flex-col gap-2 px-4 pb-4">
              {navigation.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => {
                    setActiveTab(id);
                    setError('');
                    setSuccess('');
                    setMobileMenuOpen(false);
                  }}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold ${
                    activeTab === id ? 'bg-sky-600 text-white' : 'bg-sky-600/10 text-sky-400'
                  }`}
                >
                  <Icon size={16} />
                  {label}
                </button>
              ))}
              <ThemeToggle className="w-full" />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => loadDashboard()}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-marine-700 px-3 py-2.5 text-sm font-semibold text-slate-300 hover:bg-marine-800 disabled:opacity-50"
                >
                  <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-500/30 px-3 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/10"
                >
                  <LogOut size={15} />
                  Sign out
                </button>
              </div>
            </nav>
          )}
        </header>

        <main className="max-w-7xl mx-auto p-4 md:p-7 space-y-6">
          {error && (
            <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
              {error}
            </div>
          )}
          {success && (
            <div role="status" className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm">
              {success}
            </div>
          )}

          <section className="grid gap-3 grid-cols-2 sm:grid-cols-3 xl:grid-cols-5">
            {[
              { label: 'Open deliveries', value: stats.openDeliveries || 0, icon: Package, tone: 'text-cyan-300' },
              { label: 'Jars collected today', value: stats.jarsCollectedToday || 0, icon: PackageCheck, tone: 'text-sky-400' },
              { label: 'Completed today', value: stats.completedToday || 0, icon: Truck, tone: 'text-emerald-400' },
              { label: 'Cash collected today', value: formatMoney(stats.todayCash), icon: Banknote, tone: 'text-amber-300' },
              { label: 'Online collected today', value: formatMoney(stats.todayOnline), icon: QrCode, tone: 'text-sky-300' }
            ].map(({ label, value, icon: Icon, tone }) => (
              <div key={label} className="glass-panel rounded-2xl border border-marine-800 p-4 md:p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500">{label}</p>
                  <Icon size={17} className={tone} />
                </div>
                <p className={`mt-2 text-xl md:text-2xl font-extrabold ${tone}`}>{value}</p>
              </div>
            ))}
          </section>

          {activeTab === 'todayDelivered' && (
            <section className="glass-panel overflow-hidden rounded-2xl border border-marine-800">
              <div className="flex items-center justify-between gap-3 border-b border-marine-800 p-4">
                <div className="flex items-center gap-2">
                  <PackageCheck size={18} className="text-emerald-400" />
                  <h2 className="font-bold">Today Delivered</h2>
                </div>
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400">
                  {stats.completedToday || 0}
                </span>
              </div>
              {loading ? (
                <p className="p-5 text-sm text-slate-500">Loading today's deliveries...</p>
              ) : !dashboard.todayDelivered?.length ? (
                <p className="p-5 text-sm text-slate-500">No deliveries completed today yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-marine-800 bg-marine-card text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        <th className="p-3">Time</th>
                        <th className="p-3">Customer (To Whom)</th>
                        <th className="p-3">Items</th>
                        <th className="p-3">Jars</th>
                        <th className="p-3">Mode</th>
                        <th className="p-3">Collected</th>
                        <th className="p-3 text-right">Order Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-marine-800/40">
                      {dashboard.todayDelivered.map((order) => (
                        <tr key={order._id} className="hover:bg-marine-card/30">
                          <td className="whitespace-nowrap p-3 text-slate-400">
                            {new Date(order.deliveryDate).toLocaleTimeString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </td>
                          <td className="p-3">
                            <div className="font-semibold text-white">{order.customerId?.name || 'Customer'}</div>
                            {order.customerId?.phone && (
                              <div className="text-[11px] text-slate-400">{order.customerId.phone}</div>
                            )}
                            <div className="text-[10px] text-slate-500">#{order._id.slice(-6)}</div>
                          </td>
                          <td className="p-3 text-slate-300">
                            {(order.products || [])
                              .map((product) => `${product.deliveredQuantity ?? product.quantity}x ${product.name}`)
                              .join(', ') || 'Order items'}
                          </td>
                          <td className="whitespace-nowrap p-3 font-mono text-slate-300">
                            Del: {order.bottlesDelivered || 0} | Ret: {order.bottlesReturned || 0}
                          </td>
                          <td className="p-3">
                            <span className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-bold ${
                              order.paymentMode === 'CASH'
                                ? 'border-amber-500/20 bg-amber-500/10 text-amber-300'
                                : order.paymentMode === 'ONLINE'
                                  ? 'border-sky-500/20 bg-sky-500/10 text-sky-400'
                                  : order.paymentMode === 'ADJUST FROM ADVANCE'
                                    ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                                    : 'border-slate-500/20 bg-slate-500/10 text-slate-400'
                            }`}>
                              {order.paymentMode}
                            </span>
                          </td>
                          <td className="p-3 font-mono font-bold text-emerald-400">
                            {formatMoney(Number(order.cashCollected || 0) + Number(order.onlineCollected || 0))}
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-white">
                            {formatMoney(order.totalAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeTab === 'deliveries' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold">Open delivery work</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    All agents can complete open orders for this vendor. Claims show who plans to handle an order but do not restrict delivery.
                  </p>
                </div>
                <span className="rounded-full border border-marine-700 bg-sky-600/10 px-3 py-1.5 text-xs text-sky-400">
                  {dashboard.orders.length} orders on this page
                </span>
              </div>

              {loading ? (
                <div className="glass-panel rounded-2xl border border-marine-800 py-16 text-center text-slate-400">
                  Loading shared deliveries...
                </div>
              ) : dashboard.orders.length === 0 ? (
                <div className="glass-panel rounded-2xl border border-marine-800 p-10 text-center">
                  <CheckCircle size={34} className="mx-auto mb-3 text-emerald-400" />
                  <p className="font-semibold text-slate-200">All caught up</p>
                  <p className="mt-1 text-sm text-slate-500">There are no open deliveries for your vendor.</p>
                </div>
              ) : (
                <div className="glass-panel rounded-2xl border border-marine-800 overflow-hidden divide-y divide-marine-800/70">
                  {dashboard.orders.map((order) => {
                    const form = deliveryForms[order._id] || {};
                    const agent = order.deliveryAgentId;
                    const agentId = agent?._id || agent;
                    const isMine = Boolean(agentId && agentId.toString() === currentAgentId);
                    const isClaimedByOther = Boolean(agentId && !isMine);
                    const customer = order.customerId || {};
                    const products = (order.products || []).map((product) => {
                      const productId = product.productId?.toString() || product.productId;
                      const requested = Number(product.requestedQuantity ?? product.quantity);
                      const delivered = Number(form.products?.[productId] ?? requested);
                      return { ...product, productId, requested, delivered };
                    });
                    const deliveryCharge = products.reduce(
                      (sum, product) => sum + Number(product.price || 0) * product.delivered,
                      0
                    );
                    const itemsSummary = products
                      .map((p) => `${p.requested}x ${p.name}`)
                      .join(', ');

                    return (
                      <button
                        key={order._id}
                        type="button"
                        onClick={() => setSelectedOrderId(order._id)}
                        className={`w-full text-left p-4 md:px-5 flex items-center gap-3.5 transition-colors hover:bg-marine-800/50 cursor-pointer ${
                          isMine ? 'bg-sky-500/5' : ''
                        }`}
                      >
                        <div className={`shrink-0 rounded-xl p-2.5 ${isMine ? 'bg-sky-500/10 text-cyan-300' : 'bg-marine-800 text-slate-400'}`}>
                          <Package size={19} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-white truncate">{customer.name || 'Customer'}</span>
                            <span className="text-[11px] font-mono text-slate-500">#{order._id.slice(-6)}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              isMine
                                ? 'bg-sky-500/10 text-sky-400'
                                : isClaimedByOther
                                  ? 'bg-amber-500/10 text-amber-300'
                                  : 'bg-emerald-500/10 text-emerald-400'
                            }`}>
                              {isMine ? 'CLAIMED BY YOU' : isClaimedByOther ? `WITH ${agent?.name || 'ANOTHER AGENT'}` : 'OPEN'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-400 truncate">
                            {itemsSummary || 'Order items'}
                            {order.deliverySlot ? ` · ${order.deliverySlot}` : ''}
                          </p>
                          {order.deliveryAddress && (
                            <p className="mt-0.5 text-xs text-slate-500 truncate flex items-center gap-1">
                              <MapPin size={12} className="shrink-0 text-cyan-400" />
                              <span className="truncate">{order.deliveryAddress}</span>
                            </p>
                          )}
                          {order.deliveryNotes && (
                            <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                              Note: {order.deliveryNotes}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right flex items-center gap-2.5">
                          <div>
                            <p className="text-sm font-extrabold text-cyan-300">{formatMoney(deliveryCharge)}</p>
                            <p className="text-[11px] text-slate-500">{new Date(order.createdAt).toLocaleDateString()}</p>
                          </div>
                          <ChevronRight size={18} className="text-slate-500" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedOrderId && (() => {
                const order = dashboard.orders.find((o) => o._id === selectedOrderId);
                if (!order) return null;
                const form = deliveryForms[order._id] || {};
                const agent = order.deliveryAgentId;
                const agentId = agent?._id || agent;
                const isMine = Boolean(agentId && agentId.toString() === currentAgentId);
                const isClaimedByOther = Boolean(agentId && !isMine);
                const customer = order.customerId || {};
                const advanceAmount = Number(
                  customer.advanceAmount ||
                  (Number(customer.balance || 0) < 0 ? Math.abs(Number(customer.balance)) : 0)
                );
                const jarsOutstanding = Number(customer.bottlesOutstanding || 0);
                const products = (order.products || []).map((product) => {
                  const productId = product.productId?.toString() || product.productId;
                  const requested = Number(product.requestedQuantity ?? product.quantity);
                  const delivered = Number(form.products?.[productId] ?? requested);
                  return { ...product, productId, requested, delivered };
                });
                const deliveryCharge = products.reduce(
                  (sum, product) => sum + Number(product.price || 0) * product.delivered,
                  0
                );
                const maximumJarReturn = jarsOutstanding + products
                  .filter((product) => product.isReturnable !== false)
                  .reduce((sum, product) => sum + product.delivered, 0);
                const upiUri = dashboard.vendor?.upiId
                  ? `upi://pay?${new URLSearchParams({
                    pa: dashboard.vendor.upiId,
                    pn: dashboard.vendor.name || 'Water Supplier',
                    cu: 'INR'
                  }).toString()}`
                  : '';

                return (
                  <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
                    onClick={() => setSelectedOrderId(null)}
                  >
                    <article
                      className="glass-panel w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-marine-700 shadow-2xl"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="sticky top-0 z-10 flex items-start gap-3 border-b border-marine-800 bg-marine-950/95 backdrop-blur-md p-4 md:p-5">
                        <div className={`rounded-xl p-2.5 ${isMine ? 'bg-sky-500/10 text-cyan-300' : 'bg-marine-800 text-slate-400'}`}>
                          <Package size={19} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold text-white">{customer.name || 'Customer'}</h3>
                            <span className="text-[10px] text-slate-500">#{order._id.slice(-6)}</span>
                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              isMine
                                ? 'bg-sky-500/10 text-sky-400'
                                : isClaimedByOther
                                  ? 'bg-amber-500/10 text-amber-300'
                                  : 'bg-emerald-500/10 text-emerald-400'
                            }`}>
                              {isMine ? 'CLAIMED BY YOU' : isClaimedByOther ? `WITH ${agent?.name || 'ANOTHER AGENT'}` : 'OPEN'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {new Date(order.createdAt).toLocaleDateString()}
                            {order.deliverySlot ? ` · ${order.deliverySlot}` : ''}
                          </p>
                          {order.deliveryNotes && (
                            <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                              Note: {order.deliveryNotes}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedOrderId(null)}
                          className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-marine-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          aria-label="Close order details"
                        >
                          <X size={18} />
                        </button>
                      </div>

                      <div className="space-y-4 p-4 md:p-5">
                        <div className="grid gap-2 text-sm text-slate-300">
                          {customer.phone && (
                            <a href={`tel:${customer.phone}`} className="flex items-center gap-2 text-cyan-300 hover:text-sky-600">
                              <Phone size={15} />
                              {customer.phone}
                            </a>
                          )}
                          {order.deliveryAddress && (
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.deliveryAddress)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-start gap-2 text-cyan-400 hover:underline group"
                              title="Open location in Google Maps"
                            >
                              <MapPin size={15} className="mt-0.5 shrink-0 text-cyan-400 group-hover:scale-110 transition-transform" />
                              <span className="text-slate-300 group-hover:text-cyan-300">{order.deliveryAddress}</span>
                            </a>
                          )}
                        </div>
                        {isClaimedByOther && (
                          <p className="text-sm text-slate-400">
                            Claimed by <span className="font-semibold text-amber-600 dark:text-amber-300">{agent?.name || 'another agent'}</span>; any agent can complete this delivery.
                          </p>
                        )}
                        {advanceAmount > 0 && (
                          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
                            <div className="flex items-center justify-between gap-2 font-bold text-emerald-400">
                              <span>Customer Advance Balance</span>
                              <span className="font-mono">{formatMoney(advanceAmount)}</span>
                            </div>
                          </div>
                        )}

                        <div className="rounded-xl border border-marine-800 bg-white/70 dark:bg-slate-900/60 p-3">
                          <div className="mb-2 flex items-center justify-between">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Items for delivery</p>
                            <p className="text-[10px] text-slate-500">Empty jars outstanding: {jarsOutstanding}</p>
                          </div>
                          <div className="space-y-2">
                            {products.map((product) => (
                              <div key={product.productId} className="flex items-center gap-3 text-sm">
                                <span className="min-w-0 flex-1 truncate text-slate-300">{product.name}</span>
                                <span className="text-xs text-slate-500">{formatMoney(product.price)} each</span>
                                <label className="flex items-center gap-1.5 text-xs text-slate-500">
                                  Qty
                                  <input
                                    type="number"
                                    min="0"
                                    max={product.requested}
                                    step="1"
                                    value={product.delivered}
                                    onChange={(event) => updateDeliveryForm(order._id, {
                                      products: {
                                        ...form.products,
                                        [product.productId]: event.target.value
                                      }
                                    })}
                                    className="w-16 rounded-lg border border-marine-700 bg-marine-900 px-2 py-1.5 text-center text-white"
                                  />
                                </label>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-3">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <label className="block rounded-xl border border-marine-800 bg-white/70 dark:bg-slate-900/60 p-3">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                Empty jars picked up
                              </span>
                              <span className="mt-1 block text-[11px] text-slate-500">
                                Up to {maximumJarReturn} available
                              </span>
                              <input
                                type="number"
                                min="0"
                                max={maximumJarReturn}
                                step="1"
                                value={form.bottlesReturned ?? order.bottlesReturned ?? 0}
                                onChange={(event) => updateDeliveryForm(order._id, {
                                  bottlesReturned: event.target.value
                                })}
                                className="mt-2 w-full rounded-lg border border-marine-700 bg-marine-900 px-3 py-2 text-sm text-white"
                              />
                            </label>
                            <label className="block rounded-xl border border-marine-800 bg-white/70 dark:bg-slate-900/60 p-3">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                Payment method
                              </span>
                              <select
                                value={form.paymentMethod || 'cash'}
                                onChange={(event) => updateDeliveryForm(order._id, {
                                  paymentMethod: event.target.value,
                                  ...(['due', 'advance'].includes(event.target.value) ? { cashCollected: 0 } : {})
                                })}
                                className="mt-2 w-full rounded-lg border border-marine-700 bg-marine-900 px-3 py-2 text-sm text-white"
                              >
                                <option value="cash">Cash</option>
                                <option value="online">Online (UPI)</option>
                                <option value="advance" disabled={advanceAmount <= 0}>
                                  Adjust from advance{advanceAmount <= 0 ? ' (no balance)' : ''}
                                </option>
                                <option value="due">Due (Pay Later)</option>
                              </select>
                            </label>
                          </div>
                          {form.paymentMethod === 'online' && upiUri && (
                            <div className="flex flex-col items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 text-center">
                              <p className="text-xs font-semibold text-slate-300">Customer can scan to pay to {dashboard.vendor?.upiId}</p>
                              <div className="rounded-lg bg-white p-3">
                                <QRCodeSVG value={upiUri} size={180} level="M" />
                              </div>
                              <p className="text-[11px] text-slate-400">Customer enters the payment amount in their UPI app.</p>
                            </div>
                          )}
                          {form.paymentMethod === 'online' && !upiUri && (
                            <p className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-300">
                              The vendor has not configured a UPI ID. Ask them to add one in Vendor Settings.
                            </p>
                          )}
                          <label className="block rounded-xl border border-marine-800 bg-white/70 dark:bg-slate-900/60 p-3">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              {['due', 'advance'].includes(form.paymentMethod) ? 'Amount collected' : 'Amount received'}
                            </span>
                            {form.paymentMethod === 'advance' && (
                              <span className="mt-1 block text-[11px] text-slate-500">
                                Apply the customer's {formatMoney(advanceAmount)} advance balance to this delivery.
                              </span>
                            )}
                            {form.paymentMethod === 'due' && (
                              <span className="mt-1 block text-[11px] text-slate-500">
                                No payment collected. Advance or existing dues will be adjusted automatically.
                              </span>
                            )}
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={form.cashCollected ?? 0}
                              disabled={['due', 'advance'].includes(form.paymentMethod)}
                              onChange={(event) => updateDeliveryForm(order._id, {
                                cashCollected: event.target.value
                              })}
                              className="mt-2 w-full rounded-lg border border-marine-700 bg-marine-900 px-3 py-2 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50"
                            />
                          </label>
                          <label className="block rounded-xl border border-marine-800 bg-white/70 dark:bg-slate-900/60 p-3">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              Delivery Remarks / Notes (Optional)
                            </span>
                            <input
                              type="text"
                              placeholder="e.g. Left with security, customer absent, gate code 123"
                              value={form.deliveryNotes ?? ''}
                              onChange={(event) => updateDeliveryForm(order._id, {
                                deliveryNotes: event.target.value
                              })}
                              className="mt-2 w-full rounded-lg border border-marine-700 bg-marine-900 px-3 py-2 text-sm text-white"
                            />
                          </label>
                          <p className="text-[11px] text-slate-500">
                            Cash or UPI payments are recorded when submitted. Adjust from advance uses the customer's existing credit; Due leaves the balance unpaid.
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-marine-800 pt-3">
                            <p className="text-sm font-bold text-white">
                              Delivery value <span className="text-cyan-300">{formatMoney(deliveryCharge)}</span>
                            </p>
                            <div className="flex gap-2">
                              {isMine && (
                                <button
                                  onClick={() => handleRelease(order)}
                                  disabled={savingOrderId === order._id}
                                  className="rounded-lg border border-marine-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-marine-800 disabled:opacity-50 cursor-pointer"
                                >
                                  Release
                                </button>
                              )}
                              {!isMine && !isClaimedByOther && (
                                <button
                                  onClick={() => handleClaim(order)}
                                  disabled={savingOrderId === order._id}
                                  className="rounded-lg border border-marine-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-marine-800 disabled:opacity-50 cursor-pointer"
                                >
                                  {savingOrderId === order._id ? 'Claiming...' : 'Claim'}
                                </button>
                              )}
                              <button
                                onClick={() => handleCompleteDelivery(order)}
                                disabled={savingOrderId === order._id}
                                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle size={15} />
                                {savingOrderId === order._id ? 'Saving...' : 'Complete delivery'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  </div>
                );
              })()}
            </section>
          )}

          {activeTab === 'collections' && (
            <section className="space-y-5">
              <div>
                <h2 className="text-xl font-bold">Cash collection</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Customer balances update when you record cash. Unsubmitted cash stays here until your vendor confirms receipt.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="glass-panel rounded-2xl border border-marine-800 p-5">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-amber-500/10 p-2.5 text-amber-300"><Banknote size={20} /></div>
                    <div>
                      <p className="text-xs text-slate-500">Cash collected today</p>
                      <p className="mt-1 text-2xl font-extrabold text-amber-300">{formatMoney(stats.todayCash)}</p>
                    </div>
                  </div>
                </div>
                <div className="glass-panel rounded-2xl border border-marine-800 p-5">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-sky-500/10 p-2.5 text-sky-400"><QrCode size={20} /></div>
                    <div>
                      <p className="text-xs text-slate-500">Online collected today</p>
                      <p className="mt-1 text-2xl font-extrabold text-sky-400">{formatMoney(stats.todayOnline)}</p>
                    </div>
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-5">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-amber-500/10 p-2.5 text-amber-300"><Wallet size={20} /></div>
                    <div>
                      <p className="text-xs text-slate-500">Awaiting vendor handover</p>
                      <p className="mt-1 text-2xl font-extrabold text-amber-400">{formatMoney(stats.pendingCash)}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-slate-500">Cash carries across days until marked submitted by your vendor.</p>
                </div>
              </div>

              <div className="glass-panel overflow-hidden rounded-2xl border border-marine-800">
                <div className="flex items-center gap-2 border-b border-marine-800 p-4">
                  <Clock size={17} className="text-cyan-300" />
                  <h3 className="font-bold">Recent handovers</h3>
                </div>
                {dashboard.settlements.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500">No cash handovers have been submitted yet.</p>
                ) : (
                  <div className="divide-y divide-marine-800/70">
                    {dashboard.settlements.map((settlement) => (
                      <div key={settlement._id} className="flex items-center gap-3 p-4">
                        <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-400"><CheckCircle size={16} /></div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-200">Submitted to vendor</p>
                          <p className="text-xs text-slate-500">{new Date(settlement.submittedAt).toLocaleString()}</p>
                        </div>
                        <p className="font-bold text-emerald-400">{formatMoney(settlement.amount)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
};

export default AgentDashboard;
