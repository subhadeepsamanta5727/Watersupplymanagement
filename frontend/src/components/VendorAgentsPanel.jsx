import { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CheckCircle, Download, FileText, IndianRupee, PackageCheck, Phone, Plus, RefreshCw, Trash2, UserPlus, Users, X } from 'lucide-react';

const hasUnsettledBalances = (agent) => Number(agent.pendingCash || 0) > 0 || Number(agent.pendingJars || 0) > 0;

const VendorAgentsPanel = ({ agents, authFetch, onAgentsUpdated, canCreateAgents }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [submittingAgentId, setSubmittingAgentId] = useState('');
  const [submittingJarAgentId, setSubmittingJarAgentId] = useState('');
  const [deletingAgentId, setDeletingAgentId] = useState('');
  const [updatingAgentId, setUpdatingAgentId] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportAgentId, setReportAgentId] = useState('');
  const [reportTimeframe, setReportTimeframe] = useState('today');
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const [showTodayDeliveriesModal, setShowTodayDeliveriesModal] = useState(false);
  const [todayDeliveriesAgent, setTodayDeliveriesAgent] = useState(null);
  const [todayDeliveries, setTodayDeliveries] = useState([]);
  const [todayDeliveriesLoading, setTodayDeliveriesLoading] = useState(false);
  const [todayDeliveriesError, setTodayDeliveriesError] = useState('');

  const fetchAgentReport = async (agentId, timeframe) => {
    if (!agentId) return;
    setReportLoading(true);
    setReportError('');
    try {
      const res = await authFetch(`/vendor/agents/${agentId}/report?timeframe=${timeframe}`);
      if (res?.success) {
        setReportData(res.data);
      } else {
        setReportError(res?.message || 'Could not load agent report.');
        setReportData(null);
      }
    } catch {
      setReportError('Connection failure while loading agent report.');
      setReportData(null);
    } finally {
      setReportLoading(false);
    }
  };

  const handleOpenTodayDeliveries = async (agent) => {
    setTodayDeliveriesAgent(agent);
    setTodayDeliveries([]);
    setTodayDeliveriesError('');
    setShowTodayDeliveriesModal(true);
    setTodayDeliveriesLoading(true);
    try {
      const res = await authFetch(`/vendor/agents/${agent._id}/report?timeframe=today`);
      if (!res?.success) {
        setTodayDeliveriesError(res?.message || 'Could not load today’s deliveries.');
        return;
      }

      setTodayDeliveries(
        (res.data?.dailyBreakdown || []).flatMap((day) => day.deliveriesList || [])
      );
    } catch {
      setTodayDeliveriesError('Connection failure while loading today’s deliveries.');
    } finally {
      setTodayDeliveriesLoading(false);
    }
  };

  useEffect(() => {
    if (showReportModal && reportAgentId) {
      fetchAgentReport(reportAgentId, reportTimeframe);
    }
  }, [showReportModal, reportAgentId, reportTimeframe]);

  const handleOpenReportModal = () => {
    const defaultAgentId = reportAgentId && agents.some((a) => a._id === reportAgentId)
      ? reportAgentId
      : (agents[0]?._id || '');
    setReportAgentId(defaultAgentId);
    setReportTimeframe('today');
    setReportError('');
    setShowReportModal(true);
  };

  const handleDownloadAgentReportPdf = () => {
    if (!reportData) return;
    const timeframeLabels = {
      today: 'Today',
      yesterday: 'Yesterday',
      month: 'This Month'
    };
    const periodLabel = timeframeLabels[reportData.timeframe] || reportData.timeframe;
    const formatRs = (val) => `Rs. ${Number(val || 0).toLocaleString('en-IN')}`;
    const summary = reportData.summary || {};
    const rows = reportData.dailyBreakdown || [];

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    doc.text('Delivery Agent Report', 14, 18);

    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(`Agent: ${reportData.agent?.name || 'Agent'} (${reportData.agent?.phone || ''})`, 14, 25);
    doc.text(`Period: ${periodLabel}`, 14, 30);
    doc.text(`Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`, 14, 35);

    autoTable(doc, {
      startY: 42,
      head: [['Summary Metric', 'Total']],
      body: [
        ['Submitted Deliveries', `${summary.totalDeliveries || 0}`],
        ['Jars Delivered', `${summary.totalJarsDelivered || 0}`],
        ['Returned Jars', `${summary.totalJarsReturned || 0}`],
        ['Cash Collection', formatRs(summary.totalCashCollection)],
        ['Online Collection', formatRs(summary.totalOnlineCollection)],
        ['Total Collection', formatRs(summary.totalCollection)]
      ],
      theme: 'grid',
      headStyles: { fillColor: [14, 116, 144] },
      styles: { fontSize: 9.5 }
    });

    autoTable(doc, {
      startY: (doc.lastAutoTable?.finalY || 95) + 8,
      head: [['Date', 'Deliveries', 'Jars Delivered', 'Returned Jars', 'Cash', 'Online', 'Total Collection']],
      body: rows.length > 0
        ? rows.map((day) => [
            day.label,
            `${day.deliveries}`,
            `${day.jarsDelivered}`,
            `${day.jarsReturned}`,
            formatRs(day.cashCollection),
            formatRs(day.onlineCollection),
            formatRs(day.totalCollection)
          ])
        : [['No deliveries or collections recorded in this period.', '', '', '', '', '', '']],
      theme: 'striped',
      headStyles: { fillColor: [15, 118, 110] },
      styles: { fontSize: 8.5 }
    });

    const safeAgentName = (reportData.agent?.name || 'agent').toLowerCase().replace(/[^a-z0-9]+/g, '-');

    const detailedRows = rows.flatMap((day) =>
      (day.deliveriesList || []).map((del) => [
        `${day.label} ${del.timeLabel || ''}`.trim(),
        del.customerPhone ? `${del.customerName}\n(${del.customerPhone})` : del.customerName,
        del.deliveryAddress || '-',
        del.productsSummary || '-',
        `Del: ${del.jarsDelivered} | Ret: ${del.jarsReturned}`,
        del.paymentMode,
        formatRs(del.cashCollected + del.onlineCollected),
        formatRs(del.totalAmount)
      ])
    );

    autoTable(doc, {
      startY: (doc.lastAutoTable?.finalY || 135) + 8,
      head: [['Date / Time', 'Customer', 'Address', 'Items', 'Jars', 'Mode', 'Collected', 'Order Total']],
      body: detailedRows.length > 0
        ? detailedRows
        : [['No detailed deliveries recorded in this period.', '', '', '', '', '', '', '']],
      theme: 'striped',
      headStyles: { fillColor: [30, 64, 175] },
      styles: { fontSize: 7.5 }
    });

    doc.save(`agent-report-${safeAgentName}-${reportData.timeframe}.pdf`);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    const trimmedName = name.trim();
    if (!canCreateAgents) {
      setError('An active subscription is required to add delivery agents.');
      return;
    }
    if (!trimmedName || !/^\d{10}$/.test(phone)) {
      setError('Enter the agent name and a 10-digit phone number.');
      return;
    }

    setSaving(true);
    try {
      const result = await authFetch('/vendor/agents', {
        method: 'POST',
        body: JSON.stringify({ name: trimmedName, phone })
      });
      if (!result.success) {
        setError(result.message || 'Failed to create delivery agent.');
        return;
      }

      setName('');
      setPhone('');
      setSuccess('Delivery agent created. They can sign in with phone OTP.');
      setShowCreateModal(false);
      await onAgentsUpdated();
    } catch {
      setError('Connection failure while creating the delivery agent.');
    } finally {
      setSaving(false);
    }
  };

  const submitCollection = async (agent) => {
    setError('');
    setSuccess('');
    setSubmittingAgentId(agent._id);
    try {
      const result = await authFetch(`/vendor/agents/${agent._id}/settlements`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      if (!result.success) {
        setError(result.message || 'Failed to submit the agent collection.');
        return;
      }

      setSuccess(`₹${Number(result.data.amount).toFixed(2)} from ${agent.name} marked as submitted.`);
      await onAgentsUpdated();
    } catch {
      setError('Connection failure while submitting the agent collection.');
    } finally {
      setSubmittingAgentId('');
    }
  };

  const submitJarCollection = async (agent) => {
    setError('');
    setSuccess('');
    setSubmittingJarAgentId(agent._id);
    try {
      const result = await authFetch(`/vendor/agents/${agent._id}/jar-settlements`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      if (!result.success) {
        setError(result.message || 'Failed to submit the agent jars.');
        return;
      }

      setSuccess(`${Number(result.data.jarCount)} jars from ${agent.name} marked as submitted.`);
      await onAgentsUpdated();
    } catch {
      setError('Connection failure while submitting the agent jars.');
    } finally {
      setSubmittingJarAgentId('');
    }
  };

  const deleteAgent = async (agent) => {
    setError('');
    setSuccess('');
    setDeletingAgentId(agent._id);
    try {
      const result = await authFetch(`/vendor/agents/${agent._id}`, { method: 'DELETE' });
      if (!result.success) {
        setError(result.message || 'Failed to remove the delivery agent.');
        return;
      }

      setSuccess(`${agent.name} was permanently removed. Historical records were retained.`);
      await onAgentsUpdated();
    } catch {
      setError('Connection failure while removing the delivery agent.');
    } finally {
      setDeletingAgentId('');
    }
  };

  const updateAgentStatus = async (agent, isActive) => {
    setError('');
    setSuccess('');
    setUpdatingAgentId(agent._id);
    try {
      const result = await authFetch(`/vendor/agents/${agent._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive })
      });
      if (!result.success) {
        setError(result.message || 'Failed to update the delivery agent status.');
        return;
      }

      setSuccess(`${agent.name} was ${isActive ? 'activated' : 'deactivated'}.`);
      await onAgentsUpdated();
    } catch {
      setError('Connection failure while updating the delivery agent status.');
    } finally {
      setUpdatingAgentId('');
    }
  };

  const promptAgentStatusChange = (agent) => {
    const isActive = !agent.isActive;
    setConfirmAction({
      title: `${isActive ? 'Activate' : 'Deactivate'} Agent`,
      message: isActive
        ? `Allow ${agent.name} to sign in and access agent delivery features again?`
        : `Deactivate ${agent.name}'s account? They will no longer be able to sign in or use agent delivery features.`,
      confirmLabel: `${isActive ? 'Activate' : 'Deactivate'} agent`,
      danger: !isActive,
      onConfirm: () => updateAgentStatus(agent, isActive)
    });
  };

  const promptDeleteAgent = (agent) => {
    const confirmed = window.confirm(
      `Permanently delete ${agent.name}'s login account?\n\nPending orders will return to the open queue. Historical records will be retained.`
    );
    if (confirmed) deleteAgent(agent);
  };

  const refreshAgents = async () => {
    setRefreshing(true);
    setError('');
    try {
      await onAgentsUpdated();
    } catch {
      setError('Could not refresh delivery-agent collection totals.');
    } finally {
      setRefreshing(false);
    }
  };

  const closeCreateModal = () => {
    if (saving) return;
    setShowCreateModal(false);
    setName('');
    setPhone('');
    setError('');
  };

  return (
    <section className="space-y-6 animate-tab-transition">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-white">Delivery Agents</h1>
          <p className="text-xs md:text-sm text-slate-400 mt-1">
            Create agents for your vendor account. All agents share the open delivery board and can claim work.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenReportModal}
            disabled={agents.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-4 py-2.5 text-sm font-semibold text-sky-400 hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            <FileText size={16} />
            Agent Report
          </button>
          <button
            type="button"
            onClick={() => { setError(''); setSuccess(''); setShowCreateModal(true); }}
            disabled={!canCreateAgents}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={16} />
            Add agent
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">
          {success}
        </div>
      )}
      {!canCreateAgents && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-sm">
          Agent creation and new order assignments require an active subscription. You can still review and submit collected cash and jars.
        </div>
      )}

      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCreateModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-agent-title"
            className="glass-panel-glow w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-sky-500/30 p-6"
          >
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 id="create-agent-title" className="flex items-center gap-2 text-lg font-bold text-white">
                <UserPlus size={18} className="text-cyan-400" />
                Add a delivery agent
              </h2>
              <button
                type="button"
                onClick={closeCreateModal}
                disabled={saving}
                aria-label="Close"
                className="rounded-lg p-2 text-slate-400 hover:bg-marine-800 hover:text-white disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>
            {error && (
              <div role="alert" className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
                {error}
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-400">
                  Agent name
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={100}
                    required
                    autoFocus
                    className="mt-2 w-full rounded-lg border border-marine-800 bg-marine-950/50 px-3 py-2.5 text-sm text-white"
                    placeholder="Name"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-400">
                  Phone number
                  <div className="mt-2 flex items-center rounded-lg border border-marine-800 bg-marine-950/50 px-3">
                    <Phone size={15} className="mr-2 text-slate-500" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))}
                      maxLength={10}
                      required
                      className="w-full bg-transparent py-2.5 text-sm text-white outline-none"
                      placeholder="10-digit phone"
                    />
                  </div>
                </label>
              </div>
              <p className="text-xs text-slate-500">
                Agents sign in through the phone OTP login using this number.
              </p>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={closeCreateModal}
                  disabled={saving}
                  className="rounded-lg border border-marine-700 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-marine-800 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  {saving ? 'Creating...' : 'Create agent'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="glass-panel rounded-2xl border border-marine-800 overflow-hidden">
        <div className="p-5 border-b border-marine-800 flex items-center gap-2">
          <Users size={18} className="text-cyan-400" />
          <h2 className="font-bold text-white">Your agents</h2>
          <span className="ml-auto text-xs text-slate-400">{agents.length}</span>
          <button
            type="button"
            onClick={refreshAgents}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-marine-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-marine-800 disabled:opacity-50"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
        {agents.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No delivery agents have been added.</p>
        ) : (
          <ul className="divide-y divide-marine-800/60">
            {agents.map((agent) => (
              <li key={agent._id} className="p-4 md:p-5 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-white">{agent.name}</p>
                    <p className="text-xs text-slate-400">{agent.phone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => promptAgentStatusChange(agent)}
                    disabled={updatingAgentId === agent._id}
                    aria-label={`${agent.isActive ? 'Deactivate' : 'Activate'} ${agent.name}`}
                    className={`ml-auto px-2 py-1 rounded text-[10px] font-bold cursor-pointer disabled:cursor-wait disabled:opacity-50 ${
                      agent.isActive
                        ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                        : 'bg-slate-500/10 border border-slate-500/30 text-slate-400 hover:bg-slate-500/20'
                    }`}
                  >
                    {updatingAgentId === agent._id ? 'UPDATING...' : agent.isActive ? 'ACTIVE' : 'INACTIVE'}
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl bg-marine-950/60 border border-emerald-500/20 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] uppercase tracking-wide text-emerald-400 font-semibold">Today&apos;s Collection</p>
                      <span className="text-xs font-bold text-white font-mono">
                        ₹{(Number(agent.todayCash || 0) + Number(agent.todayOnline || 0)).toFixed(2)}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-marine-card/60 border border-marine-800 px-2 py-1">
                        <span className="text-[9px] uppercase text-amber-400 block">Cash</span>
                        <span className="font-bold text-white font-mono">₹{Number(agent.todayCash || 0).toFixed(0)}</span>
                      </div>
                      <div className="rounded-lg bg-marine-card/60 border border-marine-800 px-2 py-1">
                        <span className="text-[9px] uppercase text-sky-400 block">Online</span>
                        <span className="font-bold text-white font-mono">₹{Number(agent.todayOnline || 0).toFixed(0)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-xl bg-marine-950/60 border border-amber-500/20 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-slate-500">Awaiting handover</p>
                    <p className="mt-1 font-bold text-amber-300">₹{Number(agent.pendingCash || 0).toFixed(2)}</p>
                  </div>
                  <div className="rounded-xl bg-marine-950/60 border border-amber-500/20 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-slate-500">Jars awaiting handover</p>
                    <p className="mt-1 font-bold text-amber-300">{Number(agent.pendingJars || 0)}</p>
                  </div>
                  <div className="rounded-xl bg-marine-950/60 border border-marine-800 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-slate-500">Last cash submitted</p>
                    <p className="mt-1 text-xs font-semibold text-slate-300">
                      {agent.lastSubmittedAt
                        ? `${new Date(agent.lastSubmittedAt).toLocaleString()} · ₹${Number(agent.lastSubmittedAmount || 0).toFixed(2)}`
                        : 'No cash submissions yet'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => submitCollection(agent)}
                    disabled={submittingAgentId === agent._id || Number(agent.pendingCash || 0) <= 0}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    {submittingAgentId === agent._id ? <IndianRupee size={15} /> : <CheckCircle size={15} />}
                    {submittingAgentId === agent._id ? 'Submitting...' : 'Mark cash as submitted'}
                  </button>
                  <button
                    type="button"
                    onClick={() => submitJarCollection(agent)}
                    disabled={submittingJarAgentId === agent._id || Number(agent.pendingJars || 0) <= 0}
                    className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    {submittingJarAgentId === agent._id
                      ? <RefreshCw size={15} className="animate-spin" />
                      : <CheckCircle size={15} />}
                    {submittingJarAgentId === agent._id ? 'Submitting...' : 'Mark jars as submitted'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenTodayDeliveries(agent)}
                    className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 px-3 py-2 text-sm font-semibold text-cyan-300 hover:bg-cyan-500/10 cursor-pointer"
                  >
                    <PackageCheck size={15} />
                    Today delivered
                  </button>
                  <button
                    type="button"
                    onClick={() => promptDeleteAgent(agent)}
                    disabled={hasUnsettledBalances(agent) || deletingAgentId === agent._id}
                    title={hasUnsettledBalances(agent) ? 'Settle all cash and jars before removing this agent.' : undefined}
                    className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 px-3 py-2 text-sm font-semibold text-rose-300 hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 size={15} />
                    {deletingAgentId === agent._id ? 'Removing...' : 'Remove agent'}
                  </button>
                </div>
                {hasUnsettledBalances(agent) && (
                  <p className="text-xs text-amber-300">
                    Settle all outstanding cash and jars before removing this agent.
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {showTodayDeliveriesModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowTodayDeliveriesModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="today-deliveries-title"
            className="glass-panel-glow w-full max-w-3xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-cyan-500/30 p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-3 border-b border-marine-800 pb-4">
              <div>
                <h2 id="today-deliveries-title" className="text-lg font-bold text-white">
                  Today delivered · {todayDeliveriesAgent?.name || 'Agent'}
                </h2>
                <p className="mt-1 text-xs text-slate-400">{todayDeliveriesAgent?.phone}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowTodayDeliveriesModal(false)}
                aria-label="Close today's deliveries"
                className="rounded-lg p-2 text-slate-400 hover:bg-marine-800 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {todayDeliveriesError && (
              <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
                {todayDeliveriesError}
              </div>
            )}
            {todayDeliveriesLoading ? (
              <p className="py-10 text-center text-sm text-slate-400">Loading today’s deliveries...</p>
            ) : todayDeliveriesError ? null : todayDeliveries.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">No deliveries recorded for this agent today.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-marine-800">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-marine-800 bg-marine-950/30 text-[11px] font-bold uppercase text-slate-400">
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
                    {todayDeliveries.map((delivery) => (
                      <tr key={delivery._id} className="hover:bg-marine-card/30">
                        <td className="whitespace-nowrap p-3 text-slate-400">{delivery.timeLabel}</td>
                        <td className="p-3">
                          <div className="font-semibold text-white">{delivery.customerName}</div>
                          {delivery.customerPhone && (
                            <div className="text-[11px] text-slate-400">{delivery.customerPhone}</div>
                          )}
                          {delivery.deliveryAddress && (
                            <div className="max-w-[220px] truncate text-[11px] text-slate-500" title={delivery.deliveryAddress}>
                              {delivery.deliveryAddress}
                            </div>
                          )}
                          {delivery.deliveryNotes && (
                            <div className="mt-0.5 text-[10px] text-amber-300">{delivery.deliveryNotes}</div>
                          )}
                        </td>
                        <td className="p-3 text-slate-300">{delivery.productsSummary || '—'}</td>
                        <td className="whitespace-nowrap p-3 font-mono text-slate-300">
                          Del: {delivery.jarsDelivered} | Ret: {delivery.jarsReturned}
                        </td>
                        <td className="p-3">
                          <span className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-bold ${
                            delivery.paymentMode === 'CASH'
                              ? 'border-amber-500/20 bg-amber-500/10 text-amber-300'
                              : delivery.paymentMode === 'ONLINE'
                                ? 'border-sky-500/20 bg-sky-500/10 text-sky-400'
                                : delivery.paymentMode === 'ADJUST FROM ADVANCE'
                                  ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                                  : 'border-slate-500/20 bg-slate-500/10 text-slate-400'
                          }`}>
                            {delivery.paymentMode}
                          </span>
                        </td>
                        <td className="p-3 font-mono font-bold text-emerald-400">
                          Rs. {Number(delivery.cashCollected + delivery.onlineCollected).toLocaleString('en-IN')}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-white">
                          Rs. {Number(delivery.totalAmount).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {showReportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowReportModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="agent-report-title"
            className="glass-panel-glow w-full max-w-4xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-sky-500/30 p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-marine-800 pb-4">
              <div className="flex items-center gap-2.5">
                <FileText size={20} className="text-sky-400" />
                <h2 id="agent-report-title" className="text-lg font-bold text-white">
                  Delivery Agent Report
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                aria-label="Close report"
                className="rounded-lg p-2 text-slate-400 hover:bg-marine-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-xs font-semibold text-slate-400 flex items-center gap-2">
                  Agent:
                  <select
                    value={reportAgentId}
                    onChange={(event) => setReportAgentId(event.target.value)}
                    className="rounded-lg border border-marine-700 bg-marine-900 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                  >
                    {agents.map((agent) => (
                      <option key={agent._id} value={agent._id}>
                        {agent.name} ({agent.phone})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex items-center gap-1 rounded-xl border border-marine-800 bg-marine-card p-1">
                  {[
                    { key: 'today', label: 'Today' },
                    { key: 'yesterday', label: 'Yesterday' },
                    { key: 'month', label: 'This Month' }
                  ].map((tf) => (
                    <button
                      key={tf.key}
                      type="button"
                      onClick={() => setReportTimeframe(tf.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        reportTimeframe === tf.key
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-400 hover:bg-marine-800/60 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tf.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleDownloadAgentReportPdf}
                disabled={!reportData || reportLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                <Download size={16} />
                Download PDF
              </button>
            </div>

            {reportError && (
              <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
                {reportError}
              </div>
            )}

            {reportLoading ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Loading agent report...
              </div>
            ) : reportData && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <div className="rounded-xl border border-marine-800 bg-marine-card/60 p-3">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Deliveries</span>
                    <span className="mt-1 block text-xl font-extrabold text-white">
                      {reportData.summary?.totalDeliveries || 0}
                    </span>
                  </div>
                  <div className="rounded-xl border border-marine-800 bg-marine-card/60 p-3">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Jars Delivered</span>
                    <span className="mt-1 block text-xl font-extrabold text-cyan-400">
                      {reportData.summary?.totalJarsDelivered || 0}
                    </span>
                  </div>
                  <div className="rounded-xl border border-marine-800 bg-marine-card/60 p-3">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Returned Jars</span>
                    <span className="mt-1 block text-xl font-extrabold text-amber-400">
                      {reportData.summary?.totalJarsReturned || 0}
                    </span>
                  </div>
                  <div className="rounded-xl border border-marine-800 bg-marine-card/60 p-3">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Cash Collection</span>
                    <span className="mt-1 block text-xl font-extrabold text-amber-300 font-mono">
                      Rs. {Number(reportData.summary?.totalCashCollection || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="rounded-xl border border-marine-800 bg-marine-card/60 p-3">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Online Collection</span>
                    <span className="mt-1 block text-xl font-extrabold text-sky-400 font-mono">
                      Rs. {Number(reportData.summary?.totalOnlineCollection || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                    <span className="text-[10px] font-bold uppercase text-emerald-400 block">Total Collection</span>
                    <span className="mt-1 block text-xl font-extrabold text-emerald-400 font-mono">
                      Rs. {Number(reportData.summary?.totalCollection || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-marine-800">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="bg-marine-card border-b border-marine-800 text-xs font-bold uppercase tracking-wider text-slate-400">
                        <th className="p-3.5">Date</th>
                        <th className="p-3.5">Deliveries</th>
                        <th className="p-3.5">Jars Delivered</th>
                        <th className="p-3.5">Returned Jars</th>
                        <th className="p-3.5">Cash</th>
                        <th className="p-3.5">Online</th>
                        <th className="p-3.5 text-right">Total Collection</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-marine-800/40">
                      {(reportData.dailyBreakdown || []).map((day) => (
                        <tr key={day.date} className="hover:bg-marine-card/30">
                          <td className="p-3.5 font-semibold text-white">{day.label}</td>
                          <td className="p-3.5 text-slate-300">{day.deliveries}</td>
                          <td className="p-3.5 text-cyan-400 font-semibold">{day.jarsDelivered}</td>
                          <td className="p-3.5 text-amber-400 font-semibold">{day.jarsReturned}</td>
                          <td className="p-3.5 text-amber-300 font-mono">Rs. {Number(day.cashCollection).toLocaleString('en-IN')}</td>
                          <td className="p-3.5 text-sky-400 font-mono">Rs. {Number(day.onlineCollection).toLocaleString('en-IN')}</td>
                          <td className="p-3.5 text-right font-extrabold text-emerald-400 font-mono">
                            Rs. {Number(day.totalCollection).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))}
                      {(!reportData.dailyBreakdown || reportData.dailyBreakdown.length === 0) && (
                        <tr>
                          <td colSpan="7" className="p-8 text-center text-slate-500">
                            No deliveries or collections recorded for this agent in the selected period.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Day-Wise Detailed Deliveries (To Whom, Items, Jars, Collection) */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    Day-Wise Delivery Details
                  </h3>
                  {(reportData.dailyBreakdown || []).some((day) => (day.deliveriesList || []).length > 0) ? (
                    (reportData.dailyBreakdown || []).map((day) => {
                      if (!day.deliveriesList || day.deliveriesList.length === 0) return null;
                      return (
                        <div key={`details-${day.date}`} className="rounded-xl border border-marine-800 overflow-hidden">
                          <div className="bg-marine-card px-4 py-2.5 border-b border-marine-800 flex items-center justify-between text-xs">
                            <span className="font-bold text-white">{day.label}</span>
                            <span className="text-slate-400">
                              {day.deliveries} deliver{day.deliveries === 1 ? 'y' : 'ies'} &middot; Cash: Rs. {Number(day.cashCollection).toLocaleString('en-IN')} &middot; Online: Rs. {Number(day.onlineCollection).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                              <thead>
                                <tr className="border-b border-marine-800/70 text-[11px] font-bold uppercase text-slate-400 bg-marine-950/30">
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
                                {day.deliveriesList.map((del) => (
                                  <tr key={del._id} className="hover:bg-marine-card/30">
                                    <td className="p-3 text-slate-400 whitespace-nowrap">{del.timeLabel}</td>
                                    <td className="p-3">
                                      <div className="font-semibold text-white">{del.customerName}</div>
                                      {del.customerPhone && <div className="text-[11px] text-slate-400">{del.customerPhone}</div>}
                                      {del.deliveryAddress && <div className="text-[11px] text-slate-500 truncate max-w-[220px]" title={del.deliveryAddress}>{del.deliveryAddress}</div>}
                                      {del.deliveryNotes && <div className="text-[10px] text-amber-300 mt-0.5">{del.deliveryNotes}</div>}
                                    </td>
                                    <td className="p-3 text-slate-300">{del.productsSummary || '—'}</td>
                                    <td className="p-3 font-mono text-slate-300 whitespace-nowrap">
                                      Del: {del.jarsDelivered} | Ret: {del.jarsReturned}
                                    </td>
                                    <td className="p-3">
                                      <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                                        del.paymentMode === 'CASH'
                                          ? 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                                          : del.paymentMode === 'ONLINE'
                                          ? 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                                          : 'bg-slate-500/10 text-slate-400 border border-slate-500/20'
                                      }`}>
                                        {del.paymentMode}
                                      </span>
                                    </td>
                                    <td className="p-3 font-mono font-bold text-emerald-400">
                                      Rs. {Number(del.cashCollected + del.onlineCollected).toLocaleString('en-IN')}
                                    </td>
                                    <td className="p-3 text-right font-mono font-bold text-white">
                                      Rs. {Number(del.totalAmount).toLocaleString('en-IN')}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-xl border border-marine-800 p-6 text-center text-xs text-slate-500">
                      No delivered orders recorded for this agent in the selected period.
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-sm rounded-2xl border border-marine-800 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">{confirmAction.title}</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{confirmAction.message}</p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const action = confirmAction.onConfirm;
                  setConfirmAction(null);
                  if (action) await action();
                }}
                className={`rounded-lg px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer ${
                  confirmAction.danger
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-sky-600 hover:bg-sky-500'
                }`}
              >
                {confirmAction.confirmLabel || 'Confirm Received'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default VendorAgentsPanel;
