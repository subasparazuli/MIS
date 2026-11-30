import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export const TEAM_MEMBERS = [
  'Manoj Khanal, CA',
  'Ashmita',
  'Deepika',
  'Nepal',
  'Rajiv',
  'Rina',
  'Sagar',
  'Sobina'
];

export const SERVICES_LIST = [
  'BAS',
  'Payslip/Wage',
  'Bookkeeping',
  'General'
];

// Set to true to re-link Pending Tasks module into QuickView
const SHOW_PENDING_TASKS = false;

export default function QuickViewPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const {
    currentUser,
    clients,
    services,
    basRecords,
    payslipTracking,
    ensureClientForName,
    pendingTasks,
    updatePendingTaskField,
    completePendingTask,
    addPendingTask,
    deletePendingTask,
    teamCommunications,
    addTeamCommunication,
    addCommunicationReply,
    updateCommunicationStatus,
    deleteTeamCommunication,
    setSelectedClientId,
    showToast
  } = useApp();

  // Active view: 'communications' (or 'tasks' / 'split' if SHOW_PENDING_TASKS is enabled)
  const tabParam = searchParams.get('tab') || 'communications';
  const initialView = SHOW_PENDING_TASKS && tabParam === 'tasks' ? 'tasks' : 'communications';
  const [activeView, setActiveView] = useState(initialView);

  useEffect(() => {
    if (!SHOW_PENDING_TASKS) {
      setActiveView('communications');
      if (tabParam === 'tokens') setComStatusFilter('open');
      return;
    }
    if (tabParam === 'tokens' || tabParam === 'communications') {
      setActiveView('communications');
      if (tabParam === 'tokens') setComStatusFilter('open');
    } else if (tabParam === 'deadlines') {
      setActiveView('tasks');
      setTaskPriorityFilter('critical');
    } else if (tabParam === 'tasks' || tabParam === 'not_processed') {
      setActiveView('tasks');
    }
  }, [tabParam]);

  const switchView = (view) => {
    setActiveView(view);
    setSearchParams({ tab: view });
  };

  // =========================================================================
  // VIEW 1: PENDING TASKS STATE & FILTERS
  // =========================================================================
  const [taskSearch, setTaskSearch] = useState('');
  const [taskServiceFilter, setTaskServiceFilter] = useState('all');
  const [taskStaffFilter, setTaskStaffFilter] = useState('all');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState('all');
  const [taskStatusFilter, setTaskStatusFilter] = useState('all');
  const [showAddTaskModal, setShowAddTaskModal] = useState(false);

  // New task form state
  const [newTask, setNewTask] = useState({
    task: '',
    clientId: '',
    clientName: '',
    service: 'BAS',
    assignedTo: 'Ashmita',
    dueDate: new Date().toISOString().split('T')[0],
    priority: 'High',
    status: 'Pending',
    notes: ''
  });

  const filteredTasks = pendingTasks.filter((t) => {
    if (taskSearch.trim()) {
      const q = taskSearch.toLowerCase();
      const match =
        (t.task || '').toLowerCase().includes(q) ||
        (t.clientName || '').toLowerCase().includes(q) ||
        (t.assignedTo || '').toLowerCase().includes(q) ||
        (t.notes || '').toLowerCase().includes(q);
      if (!match) return false;
    }
    if (taskServiceFilter !== 'all' && (t.service || '').toLowerCase() !== taskServiceFilter.toLowerCase()) {
      return false;
    }
    if (taskStaffFilter !== 'all' && (t.assignedTo || '').toLowerCase() !== taskStaffFilter.toLowerCase()) {
      return false;
    }
    if (taskPriorityFilter !== 'all' && (t.priority || '').toLowerCase() !== taskPriorityFilter.toLowerCase()) {
      return false;
    }
    if (taskStatusFilter !== 'all' && (t.status || '').toLowerCase() !== taskStatusFilter.toLowerCase()) {
      return false;
    }
    return true;
  });

  const pendingCount = pendingTasks.filter((t) => t.status !== 'Completed').length;
  const criticalCount = pendingTasks.filter((t) => (t.priority === 'Critical' || t.priority === 'High') && t.status !== 'Completed').length;

  const handleCreateTask = (e) => {
    e.preventDefault();
    if (!newTask.task.trim()) {
      showToast('Please enter a task title.', 'error');
      return;
    }
    let cName = newTask.clientName;
    if (!cName && newTask.clientId) {
      const found = clients.find((c) => c.id === newTask.clientId);
      if (found) cName = found.name;
    }
    addPendingTask({ ...newTask, clientName: cName || 'General Client' });
    setNewTask({
      task: '',
      clientId: '',
      clientName: '',
      service: 'BAS',
      assignedTo: 'Ashmita',
      dueDate: new Date().toISOString().split('T')[0],
      priority: 'High',
      status: 'Pending',
      notes: ''
    });
    setShowAddTaskModal(false);
  };

  // Jump from task to team chat pre-filled
  const handleDiscussTask = (task) => {
    setActiveView('communications');
    setSearchParams({ tab: 'communications' });
    setComForm((prev) => ({
      ...prev,
      content: `Discussion on task "${task.task}": @${task.assignedTo} `,
      clientTagId: task.clientId || '',
      taskTagId: task.id
    }));
    showToast(`Pre-filled team communication for task "${task.task}".`);
  };

  // =========================================================================
  // VIEW 2: TEAM COMMUNICATIONS STATE & COMPOSER
  // =========================================================================
  const [comStatusFilter, setComStatusFilter] = useState('all');
  const [comSearch, setComSearch] = useState('');
  const [expandedThreads, setExpandedThreads] = useState({});

  // Communication composer state
  const [comForm, setComForm] = useState({
    content: '',
    clientTagName: '',
    serviceTagId: '',
    selectedMentions: [],
    status: 'Open'
  });

  // Deduplicated client list across Clients directory, BAS, and Payslips
  const allClientOptions = React.useMemo(() => {
    const map = new Map();
    clients.forEach((c) => {
      if (c.name) map.set(c.name.trim().toLowerCase(), { id: c.id, name: c.name.trim() });
    });
    basRecords.forEach((b) => {
      if (b.clientName) {
        const key = b.clientName.trim().toLowerCase();
        if (!map.has(key)) map.set(key, { id: b.clientId || null, name: b.clientName.trim() });
      }
    });
    payslipTracking.forEach((p) => {
      if (p.company) {
        const key = p.company.trim().toLowerCase();
        if (!map.has(key)) map.set(key, { id: p.clientId || null, name: p.company.trim() });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [clients, basRecords, payslipTracking]);

  // Service options for Tag Service dropdown
  const serviceOptions = React.useMemo(() => {
    const base = [
      { id: 'bas', name: 'BAS' },
      { id: 'payslip', name: 'Payslip / Wage' }
    ];
    (services || []).forEach((s) => {
      if (s.id !== 'bas' && s.id !== 'payslip') {
        base.push({ id: s.id, name: s.name });
      }
    });
    return base;
  }, [services]);

  // Reply input state per communication: { [comId]: { content: '', statusChange: '' } }
  const [replyInputs, setReplyInputs] = useState({});

  const toggleThread = (comId) => {
    setExpandedThreads((prev) => ({ ...prev, [comId]: !prev[comId] }));
  };

  const handlePostCommunication = (e) => {
    e.preventDefault();
    if (!comForm.content.trim()) {
      showToast('Please type a communication message.', 'error');
      return;
    }

    let clientTag = null;
    if (comForm.clientTagName) {
      const matched = allClientOptions.find((item) => item.name === comForm.clientTagName);
      if (matched) {
        const ensured = ensureClientForName(matched.name, matched.id);
        clientTag = { id: ensured.id, name: ensured.name };
      }
    }

    let serviceTag = null;
    if (comForm.serviceTagId) {
      const svc = serviceOptions.find((s) => s.id === comForm.serviceTagId);
      if (svc) serviceTag = { id: svc.id, name: svc.name };
    }

    // Auto-detect mentions in text (@Name)
    const detectedMentions = [...comForm.selectedMentions];
    TEAM_MEMBERS.forEach((member) => {
      const firstName = member.split(' ')[0];
      if (
        (comForm.content.includes(`@${member}`) || comForm.content.includes(`@${firstName}`)) &&
        !detectedMentions.includes(member)
      ) {
        detectedMentions.push(member);
      }
    });

    addTeamCommunication({
      content: comForm.content,
      clientTag,
      serviceTag,
      mentions: detectedMentions,
      isStatusRelated: true,
      status: comForm.status || 'Open',
      severity: 'Normal'
    });

    setComForm({
      content: '',
      clientTagName: '',
      serviceTagId: '',
      selectedMentions: [],
      status: 'Open'
    });
  };

  const handleSendReply = (comId) => {
    const input = replyInputs[comId] || { content: '', statusChange: '' };
    if (!input.content.trim() && !input.statusChange) {
      showToast('Please enter a response message or select a status change.', 'error');
      return;
    }
    addCommunicationReply(comId, {
      content: input.content || (input.statusChange ? `Status updated to ${input.statusChange}` : ''),
      statusChange: input.statusChange || null
    });
    setReplyInputs((prev) => ({ ...prev, [comId]: { content: '', statusChange: '' } }));
    setExpandedThreads((prev) => ({ ...prev, [comId]: true }));
  };

  const handleInsertMention = (member) => {
    const mentionTag = `@${member} `;
    setComForm((prev) => ({
      ...prev,
      content: prev.content + mentionTag,
      selectedMentions: prev.selectedMentions.includes(member)
        ? prev.selectedMentions
        : [...prev.selectedMentions, member]
    }));
  };

  const filteredCommunications = teamCommunications.filter((com) => {
    if (comStatusFilter === 'open' && com.status === 'Resolved') {
      return false;
    }
    if (comStatusFilter === 'resolved' && com.status !== 'Resolved') {
      return false;
    }
    if (comSearch.trim()) {
      const q = comSearch.toLowerCase();
      const match =
        (com.content || '').toLowerCase().includes(q) ||
        (com.author?.name || '').toLowerCase().includes(q) ||
        (com.clientTag?.name || '').toLowerCase().includes(q) ||
        (com.serviceTag?.name || '').toLowerCase().includes(q) ||
        (com.taskTag?.title || '').toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  const openIssuesCount = teamCommunications.filter((c) => c.status !== 'Resolved').length;

  const handleInspectClient = (clientId) => {
    if (clientId) {
      setSelectedClientId(clientId);
      navigate(`/clients/${clientId}`);
    }
  };

  // Helper to format text with highlighted @mentions
  const renderMessageContent = (text) => {
    if (!text) return null;
    const parts = text.split(/(@[\w\s,.'-]+?(?=\s|[.,!?]|$))/g);
    return parts.map((part, i) => {
      if (part.startsWith('@')) {
        return (
          <span key={i} className="inline-block px-1.5 py-0.5 rounded-md bg-primary/10 text-primary font-semibold text-sm mx-0.5">
            {part}
          </span>
        );
      }
      return part;
    });
  };

  return (
    <div className="flex flex-col w-full pb-16">
      {/* Page Title & Modern Chat Filter Bar */}
      <div className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-outline-variant/20 mb-6">
        <h1 className="font-headline-lg text-2xl lg:text-3xl font-bold text-on-surface tracking-tight">
          Team Communications
        </h1>

        <div className="flex flex-wrap items-center gap-3">
          {/* Status Filter Pills */}
          <div className="inline-flex items-center p-1 rounded-xl bg-surface-container-low border border-outline-variant/30">
            {[
              { id: 'all', label: 'All', count: teamCommunications.length },
              { id: 'open', label: 'Open', count: openIssuesCount },
              { id: 'resolved', label: 'Resolved', count: teamCommunications.length - openIssuesCount },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setComStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                  comStatusFilter === tab.id
                    ? 'bg-surface-container-lowest text-on-surface shadow-2xs'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[11px] text-secondary font-medium">{tab.count}</span>
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-secondary text-[18px]">
              search
            </span>
            <input
              type="text"
              value={comSearch}
              onChange={(e) => setComSearch(e.target.value)}
              placeholder="Search messages..."
              className="w-full h-10 pl-9 pr-8 rounded-xl bg-surface-container-lowest text-sm text-on-surface border border-outline-variant/40 focus:border-primary focus:outline-none"
            />
            {comSearch && (
              <button
                type="button"
                onClick={() => setComSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Modern 2-View Segmented Switcher (Preserved - unlinked when SHOW_PENDING_TASKS is false) */}
      {SHOW_PENDING_TASKS && (
        <div className="flex items-center justify-between border-b border-outline-variant/30 pb-3 mb-4">
          <div className="flex items-center gap-2 p-1 bg-surface-container-low rounded-xl border border-outline-variant/20">
            <button
              type="button"
              onClick={() => switchView('tasks')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 ${activeView === 'tasks'
                  ? 'bg-surface-container-lowest text-primary shadow-xs'
                  : 'text-secondary hover:text-on-surface'
                }`}
            >
              <span className="material-symbols-outlined text-[18px]">checklist</span>
              <span>1. Pending Tasks / Works</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-primary/10 text-primary">
                {pendingTasks.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => switchView('communications')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 ${activeView === 'communications'
                  ? 'bg-surface-container-lowest text-primary shadow-xs'
                  : 'text-secondary hover:text-on-surface'
                }`}
            >
              <span className="material-symbols-outlined text-[18px]">forum</span>
              <span>2. Team Communications</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${openIssuesCount > 0 ? 'bg-error-container text-error' : 'bg-surface-container text-secondary'
                }`}>
                {teamCommunications.length}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => switchView(activeView === 'split' ? 'tasks' : 'split')}
            className={`hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${activeView === 'split'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container-lowest hover:bg-surface-container text-secondary border-outline-variant/30'
              }`}
            title="Toggle Side-by-Side View"
          >
            <span className="material-symbols-outlined text-[16px]">view_column</span>
            <span>{activeView === 'split' ? 'Single View' : 'Split View'}</span>
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2-SECTION LAYOUT (SINGLE VIEW OR SPLIT VIEW) */}
      {/* ========================================================================= */}
      <div className={`grid gap-5 ${SHOW_PENDING_TASKS && activeView === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>

        {/* ===================================================================== */}
        {/* VIEW 1: PENDING TASKS / WORKS (TABLE FORMAT) - UNLINKED MODULE */}
        {/* ===================================================================== */}
        {SHOW_PENDING_TASKS && (activeView === 'tasks' || activeView === 'split') && (
          <div className="flex flex-col w-full">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[20px]">checklist</span>
                <h2 className="text-sm font-bold uppercase tracking-wider text-on-surface">
                  Pending Tasks &amp; Works Register
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs text-secondary">
                <span>{filteredTasks.length} shown</span>
                <span>•</span>
                <span className="text-rose-700 font-bold">{criticalCount} critical</span>
              </div>
            </div>

            {/* Filter & Search Strip */}
            <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/30 p-2.5 mb-3 shadow-2xs">
              <div className="flex flex-wrap items-center gap-2">
                {/* Search */}
                <div className="relative flex-1 min-w-[180px]">
                  <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-secondary text-[16px]">
                    search
                  </span>
                  <input
                    type="text"
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    placeholder="Search pending tasks..."
                    className="w-full h-8 pl-8 pr-3 rounded-lg bg-surface-container-low text-xs text-on-surface placeholder:text-outline/50 border border-outline-variant/20 focus:border-primary focus:outline-none"
                  />
                  {taskSearch && (
                    <button
                      type="button"
                      onClick={() => setTaskSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface"
                    >
                      <span className="material-symbols-outlined text-[13px]">close</span>
                    </button>
                  )}
                </div>

                {/* Service Filter */}
                <select
                  value={taskServiceFilter}
                  onChange={(e) => setTaskServiceFilter(e.target.value)}
                  className="h-8 px-2 rounded-lg bg-surface-container text-xs text-on-surface border border-outline-variant/30 focus:outline-none cursor-pointer"
                >
                  <option value="all">Service: All</option>
                  {SERVICES_LIST.map((s) => (
                    <option key={s} value={s.toLowerCase()}>{s}</option>
                  ))}
                </select>

                {/* Staff Filter */}
                <select
                  value={taskStaffFilter}
                  onChange={(e) => setTaskStaffFilter(e.target.value)}
                  className="h-8 px-2 rounded-lg bg-surface-container text-xs text-on-surface border border-outline-variant/30 focus:outline-none cursor-pointer"
                >
                  <option value="all">Staff: All</option>
                  {TEAM_MEMBERS.map((m) => (
                    <option key={m} value={m.toLowerCase()}>{m}</option>
                  ))}
                </select>

                {/* Priority Filter */}
                <select
                  value={taskPriorityFilter}
                  onChange={(e) => setTaskPriorityFilter(e.target.value)}
                  className="h-8 px-2 rounded-lg bg-surface-container text-xs text-on-surface border border-outline-variant/30 focus:outline-none cursor-pointer"
                >
                  <option value="all">Priority: All</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>

                {/* Status Filter */}
                <select
                  value={taskStatusFilter}
                  onChange={(e) => setTaskStatusFilter(e.target.value)}
                  className="h-8 px-2 rounded-lg bg-surface-container text-xs text-on-surface border border-outline-variant/30 focus:outline-none cursor-pointer"
                >
                  <option value="all">Status: All</option>
                  <option value="pending">Pending</option>
                  <option value="in progress">In Progress</option>
                  <option value="awaiting review">Awaiting Review</option>
                  <option value="completed">Completed</option>
                </select>

                {/* Reset */}
                {(taskSearch || taskServiceFilter !== 'all' || taskStaffFilter !== 'all' || taskPriorityFilter !== 'all' || taskStatusFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setTaskSearch('');
                      setTaskServiceFilter('all');
                      setTaskStaffFilter('all');
                      setTaskPriorityFilter('all');
                      setTaskStatusFilter('all');
                    }}
                    className="text-xs text-primary font-bold hover:underline ml-auto"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Pending Tasks Table */}
            <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/30 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[700px]">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant/20 text-secondary uppercase font-semibold text-[11px] tracking-wide">
                      <th className="py-2.5 px-2.5 w-8 text-center">#</th>
                      <th className="py-2.5 px-3 min-w-[200px]">Task / Work Description</th>
                      <th className="py-2.5 px-3 min-w-[150px]">Client Entity</th>
                      <th className="py-2.5 px-2.5 min-w-[90px]">Service</th>
                      <th className="py-2.5 px-2.5 min-w-[110px]">Assigned Staff</th>
                      <th className="py-2.5 px-2.5 min-w-[95px]">Due Date</th>
                      <th className="py-2.5 px-2.5 min-w-[85px]">Priority</th>
                      <th className="py-2.5 px-2.5 min-w-[110px]">Status</th>
                      <th className="py-2.5 px-2.5 text-right w-24">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/15 font-normal">
                    {filteredTasks.map((t, idx) => {
                      const isDone = t.status === 'Completed';
                      return (
                        <tr
                          key={t.id}
                          className={`hover:bg-surface-container-low/50 transition group ${isDone ? 'opacity-50 bg-slate-50/60' : ''
                            }`}
                        >
                          {/* Index */}
                          <td className="py-2 px-2.5 text-center text-secondary font-mono text-[11px]">
                            {idx + 1}
                          </td>

                          {/* Task Description */}
                          <td className="py-2 px-3">
                            <div className="flex flex-col">
                              <span className={`font-semibold text-on-surface ${isDone ? 'line-through text-secondary' : ''}`}>
                                {t.task}
                              </span>
                              {t.notes && (
                                <span className="text-[11px] text-secondary truncate max-w-[280px]">
                                  {t.notes}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Client */}
                          <td className="py-2 px-3">
                            <button
                              type="button"
                              onClick={() => handleInspectClient(t.clientId)}
                              className="font-medium text-primary hover:underline text-left truncate max-w-[160px] block"
                              title={t.clientName}
                            >
                              {t.clientName}
                            </button>
                          </td>

                          {/* Service */}
                          <td className="py-2 px-2.5">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-surface-container text-secondary">
                              {t.service}
                            </span>
                          </td>

                          {/* Assigned Staff */}
                          <td className="py-2 px-2.5">
                            <select
                              value={t.assignedTo || ''}
                              onChange={(e) => updatePendingTaskField(t.id, 'assignedTo', e.target.value)}
                              className="w-full text-xs font-medium py-1 px-1.5 rounded bg-transparent hover:bg-surface-container-low border border-transparent hover:border-outline-variant/30 focus:border-primary focus:outline-none text-on-surface"
                            >
                              {TEAM_MEMBERS.map((m) => (
                                <option key={m} value={m}>{m}</option>
                              ))}
                            </select>
                          </td>

                          {/* Due Date */}
                          <td className="py-2 px-2.5 text-secondary font-mono text-[11px]">
                            {t.dueDate}
                          </td>

                          {/* Priority */}
                          <td className="py-2 px-2.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${t.priority === 'Critical'
                                  ? 'bg-rose-100 text-rose-900 border border-rose-200'
                                  : t.priority === 'High'
                                    ? 'bg-orange-100 text-orange-900 border border-orange-200'
                                    : t.priority === 'Medium'
                                      ? 'bg-amber-100 text-amber-900 border border-amber-200'
                                      : 'bg-slate-100 text-slate-700'
                                }`}
                            >
                              {t.priority}
                            </span>
                          </td>

                          {/* Status */}
                          <td className="py-2 px-2.5">
                            <select
                              value={t.status || 'Pending'}
                              onChange={(e) => updatePendingTaskField(t.id, 'status', e.target.value)}
                              className={`text-xs font-bold px-2 py-1 rounded-lg border transition focus:outline-none cursor-pointer ${t.status === 'Completed'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                  : t.status === 'In Progress'
                                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                                    : t.status === 'Awaiting Review'
                                      ? 'bg-sky-50 text-sky-800 border-sky-300'
                                      : 'bg-surface-container text-on-surface border-outline-variant/20'
                                }`}
                            >
                              <option value="Pending">Pending</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Awaiting Review">Awaiting Review</option>
                              <option value="Completed">Completed</option>
                            </select>
                          </td>

                          {/* Actions */}
                          <td className="py-2 px-2.5 text-right">
                            <div className="flex items-center justify-end gap-1">
                              {/* Toggle Complete */}
                              <button
                                type="button"
                                onClick={() => completePendingTask(t.id)}
                                className={`h-6 w-6 rounded flex items-center justify-center transition ${isDone
                                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                    : 'text-secondary hover:text-emerald-700 hover:bg-surface-container'
                                  }`}
                                title={isDone ? 'Mark as Pending' : 'Mark as Completed'}
                              >
                                <span className="material-symbols-outlined text-[15px]">check</span>
                              </button>

                              {/* Discuss in Team Chat */}
                              <button
                                type="button"
                                onClick={() => handleDiscussTask(t)}
                                className="h-6 w-6 rounded text-secondary hover:text-primary hover:bg-surface-container flex items-center justify-center transition"
                                title="Discuss in Team Communications"
                              >
                                <span className="material-symbols-outlined text-[15px]">chat</span>
                              </button>

                              {/* Delete */}
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`Delete task "${t.task}"?`)) {
                                    deletePendingTask(t.id);
                                  }
                                }}
                                className="opacity-0 group-hover:opacity-100 h-6 w-6 rounded text-outline hover:text-error hover:bg-surface-container flex items-center justify-center transition"
                                title="Delete task"
                              >
                                <span className="material-symbols-outlined text-[15px]">delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {filteredTasks.length === 0 && (
                <div className="p-8 text-center text-xs text-secondary">
                  <span className="material-symbols-outlined text-[32px] text-outline block mb-1">done_all</span>
                  <p className="font-bold text-on-surface">No pending tasks matching filters</p>
                  <p className="text-secondary mt-0.5">All tasks completed or cleared.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* VIEW 2: TEAM COMMUNICATIONS (MODERN CHAT INTERFACE) */}
        {/* ===================================================================== */}
        {(!SHOW_PENDING_TASKS || activeView === 'communications' || activeView === 'split') && (
          <div className="flex flex-col w-full max-w-5xl mx-auto">
            {/* Modern Chat Composer */}
            <div
              id="com-composer"
              className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4 sm:p-5 mb-6 shadow-xs"
            >
              <form onSubmit={handlePostCommunication} className="flex flex-col gap-3.5">
                <textarea
                  rows={2}
                  value={comForm.content}
                  onChange={(e) => setComForm({ ...comForm, content: e.target.value })}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      handlePostCommunication(e);
                    }
                  }}
                  placeholder="Write a message to your team... (Ctrl+Enter to send)"
                  className="w-full text-sm leading-relaxed px-4 py-3 rounded-xl bg-surface-container-low/70 border border-outline-variant/30 focus:border-primary focus:bg-surface-container-lowest focus:outline-none text-on-surface resize-none transition"
                />

                {/* Composer Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Tag Client */}
                    <div className="relative flex items-center">
                      <span className="material-symbols-outlined text-[16px] text-secondary absolute left-2.5 pointer-events-none">
                        business
                      </span>
                      <select
                        value={comForm.clientTagName}
                        onChange={(e) => setComForm({ ...comForm, clientTagName: e.target.value })}
                        className="h-9 pl-8 pr-3 rounded-xl bg-surface-container-low hover:bg-surface-container text-xs font-medium text-on-surface border border-outline-variant/30 max-w-[180px] truncate focus:outline-none cursor-pointer transition"
                      >
                        <option value="">Client</option>
                        {allClientOptions.map((c) => (
                          <option key={c.name} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                    </div>

                    {/* Tag Service */}
                    <div className="relative flex items-center">
                      <span className="material-symbols-outlined text-[16px] text-secondary absolute left-2.5 pointer-events-none">
                        work
                      </span>
                      <select
                        value={comForm.serviceTagId}
                        onChange={(e) => setComForm({ ...comForm, serviceTagId: e.target.value })}
                        className="h-9 pl-8 pr-3 rounded-xl bg-surface-container-low hover:bg-surface-container text-xs font-medium text-on-surface border border-outline-variant/30 max-w-[170px] truncate focus:outline-none cursor-pointer transition"
                      >
                        <option value="">Service</option>
                        {serviceOptions.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>

                    {/* Quick Mention */}
                    <div className="relative flex items-center">
                      <span className="material-symbols-outlined text-[16px] text-secondary absolute left-2.5 pointer-events-none">
                        alternate_email
                      </span>
                      <select
                        onChange={(e) => {
                          if (e.target.value) handleInsertMention(e.target.value);
                          e.target.value = '';
                        }}
                        className="h-9 pl-8 pr-3 rounded-xl bg-surface-container-low hover:bg-surface-container text-xs font-medium text-on-surface border border-outline-variant/30 focus:outline-none cursor-pointer transition"
                        defaultValue=""
                      >
                        <option value="" disabled>Mention</option>
                        {TEAM_MEMBERS.map((m) => (
                          <option key={m} value={m}>@{m}</option>
                        ))}
                      </select>
                    </div>

                    {/* Status selector */}
                    <select
                      value={comForm.status}
                      onChange={(e) => setComForm({ ...comForm, status: e.target.value })}
                      className="h-9 px-3 text-xs font-medium rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface border border-outline-variant/30 focus:outline-none cursor-pointer transition"
                    >
                      <option value="Open">Open</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Waiting on Client">Waiting on Client</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    className="h-9 px-4 bg-primary hover:bg-primary/90 text-on-primary rounded-xl text-sm font-semibold transition flex items-center gap-1.5 ml-auto"
                  >
                    <span>Send</span>
                    <span className="material-symbols-outlined text-[16px]">send</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Modern Chat Stream */}
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/35 divide-y divide-outline-variant/20 shadow-2xs overflow-hidden">
              {filteredCommunications.map((com) => {
                const isExpanded = expandedThreads[com.id] || (com.responses && com.responses.length > 0);
                const replyState = replyInputs[com.id] || { content: '', statusChange: '' };
                const statusPillClass =
                  com.status === 'Resolved'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                    : com.status === 'In Progress'
                      ? 'bg-amber-50 text-amber-800 border-amber-200/80'
                      : com.status === 'Waiting on Client'
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200/80'
                        : 'bg-surface-container text-on-surface border-outline-variant/40';

                return (
                  <div
                    key={com.id}
                    className="group p-5 sm:p-6 hover:bg-surface-container-low/40 transition-colors"
                  >
                    <div className="flex items-start gap-3.5">
                      {/* Avatar */}
                      <div className="w-10 h-10 rounded-full bg-surface-container text-on-surface font-bold flex items-center justify-center text-xs shrink-0 border border-outline-variant/30">
                        {com.author?.avatar || (com.author?.name ? com.author.name.slice(0, 2).toUpperCase() : 'US')}
                      </div>

                      {/* Message Content Column */}
                      <div className="flex-1 min-w-0">
                        {/* Top Row: Name, Time & Status */}
                        <div className="flex items-start justify-between gap-3 mb-1.5">
                          <div className="flex flex-wrap items-baseline gap-2 min-w-0">
                            <span className="text-sm font-semibold text-on-surface">
                              {com.author?.name || 'Team Member'}
                            </span>
                            {com.author?.role && (
                              <span className="text-xs text-secondary font-medium">
                                {com.author.role}
                              </span>
                            )}
                            <span className="text-xs text-secondary/80">
                              {com.createdAt}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <select
                              value={com.status || 'Open'}
                              onChange={(e) => updateCommunicationStatus(com.id, e.target.value)}
                              className={`h-7 text-xs font-medium px-2.5 rounded-full border transition focus:outline-none cursor-pointer ${statusPillClass}`}
                            >
                              <option value="Open">Open</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Waiting on Client">Waiting on Client</option>
                              <option value="Resolved">Resolved</option>
                            </select>

                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm('Delete this message?')) {
                                  deleteTeamCommunication(com.id);
                                }
                              }}
                              className="p-1.5 rounded-lg text-secondary/60 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:text-error hover:bg-error/10 transition flex items-center justify-center"
                              title="Delete message"
                              aria-label="Delete message"
                            >
                              <span className="material-symbols-outlined text-[17px]">delete</span>
                            </button>
                          </div>
                        </div>

                        {/* Message Text */}
                        <p className="text-[15px] text-on-surface leading-relaxed mb-3 whitespace-pre-wrap">
                          {renderMessageContent(com.content)}
                        </p>

                        {/* Context Chips */}
                        {(com.clientTag || com.serviceTag || com.taskTag) && (
                          <div className="flex flex-wrap items-center gap-2 mb-3">
                            {com.clientTag && (
                              <button
                                type="button"
                                onClick={() => handleInspectClient(com.clientTag.id)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface font-medium text-xs transition"
                              >
                                <span className="material-symbols-outlined text-[14px] text-secondary">business</span>
                                <span>{com.clientTag.name}</span>
                              </button>
                            )}

                            {com.serviceTag && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container-low border border-outline-variant/30 text-on-surface-variant font-medium text-xs">
                                <span className="material-symbols-outlined text-[14px] text-secondary">work</span>
                                <span>{com.serviceTag.name}</span>
                              </span>
                            )}

                            {com.taskTag && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container-low border border-outline-variant/30 text-on-surface-variant font-medium text-xs">
                                <span className="material-symbols-outlined text-[14px] text-secondary">task_alt</span>
                                <span>{com.taskTag.title}</span>
                              </span>
                            )}
                          </div>
                        )}

                        {/* Threaded Replies */}
                        {com.responses && com.responses.length > 0 && isExpanded && (
                          <div className="mt-3 mb-3 pl-4 border-l-2 border-outline-variant/40 space-y-3">
                            {com.responses.map((resp) => (
                              <div key={resp.id} className="flex items-start gap-2.5">
                                <div className="w-7 h-7 rounded-full bg-surface-container-high text-on-surface font-semibold flex items-center justify-center text-[11px] shrink-0 mt-0.5">
                                  {resp.author?.avatar || (resp.author?.name ? resp.author.name.slice(0, 2).toUpperCase() : 'US')}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-semibold text-on-surface">{resp.author?.name}</span>
                                    <span className="text-xs text-secondary">{resp.createdAt}</span>
                                    {resp.statusChange && (
                                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-surface-container text-on-surface font-medium">
                                        {resp.statusChange}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-sm text-on-surface-variant mt-0.5 leading-relaxed">
                                    {renderMessageContent(resp.content)}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Reply Action / Inline Reply Composer */}
                        <div className="flex flex-col gap-2.5 pt-1">
                          <div>
                            <button
                              type="button"
                              onClick={() => toggleThread(com.id)}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary hover:text-on-surface transition"
                            >
                              <span className="material-symbols-outlined text-[16px]">
                                {isExpanded ? 'chat_bubble' : 'reply'}
                              </span>
                              <span>
                                {com.responses?.length
                                  ? `${com.responses.length} ${com.responses.length === 1 ? 'reply' : 'replies'}`
                                  : 'Reply'}
                              </span>
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={replyState.content}
                                onChange={(e) =>
                                  setReplyInputs((prev) => ({
                                    ...prev,
                                    [com.id]: { ...(prev[com.id] || {}), content: e.target.value }
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSendReply(com.id);
                                }}
                                placeholder="Reply in thread..."
                                className="flex-1 min-w-[200px] h-10 px-3.5 rounded-xl bg-surface-container-low text-sm text-on-surface border border-outline-variant/30 focus:border-primary focus:bg-surface-container-lowest focus:outline-none transition"
                              />

                              {com.isStatusRelated && (
                                <select
                                  value={replyState.statusChange || ''}
                                  onChange={(e) =>
                                    setReplyInputs((prev) => ({
                                      ...prev,
                                      [com.id]: { ...(prev[com.id] || {}), statusChange: e.target.value }
                                    }))
                                  }
                                  className="h-10 px-3 rounded-xl bg-surface-container-low text-xs text-on-surface border border-outline-variant/30 font-medium focus:outline-none cursor-pointer"
                                >
                                  <option value="">Status</option>
                                  <option value="In Progress">In Progress</option>
                                  <option value="Waiting on Client">Waiting on Client</option>
                                  <option value="Resolved">Resolved</option>
                                </select>
                              )}

                              <button
                                type="button"
                                onClick={() => handleSendReply(com.id)}
                                className="h-10 px-4 rounded-xl bg-primary text-on-primary hover:bg-primary/90 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                                title="Send Reply"
                              >
                                <span className="material-symbols-outlined text-[16px]">send</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {filteredCommunications.length === 0 && (
                <div className="p-12 text-center text-sm text-secondary">
                  <span className="material-symbols-outlined text-[36px] text-outline block mb-2">chat_bubble_outline</span>
                  <p className="font-semibold text-on-surface">No messages found</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add Task Modal (Preserved - unlinked when SHOW_PENDING_TASKS is false) */}
      {SHOW_PENDING_TASKS && showAddTaskModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-xl max-w-md w-full p-5 border border-outline-variant/30 shadow-xl animate-scale-in">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20 mb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[20px]">add_task</span>
                <h3 className="font-headline-sm text-base font-bold text-on-surface">
                  Create Pending Task
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddTaskModal(false)}
                className="text-secondary hover:text-on-surface p-1 rounded-lg hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Task Title <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newTask.task}
                  onChange={(e) => setNewTask({ ...newTask, task: e.target.value })}
                  placeholder="e.g. Lodge Q1 BAS or Re-run payroll batch..."
                  className="w-full text-xs px-3 py-2 rounded-lg bg-surface-container border border-outline-variant/30 focus:border-primary focus:outline-none text-on-surface"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Client Entity
                </label>
                <select
                  value={newTask.clientId}
                  onChange={(e) => {
                    const found = clients.find((c) => c.id === e.target.value);
                    setNewTask({
                      ...newTask,
                      clientId: e.target.value,
                      clientName: found ? found.name : ''
                    });
                  }}
                  className="w-full text-xs px-3 py-2 rounded-lg bg-surface-container border border-outline-variant/30 focus:border-primary focus:outline-none text-on-surface"
                >
                  <option value="">-- General Practice / Unassigned --</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">Service</label>
                  <select
                    value={newTask.service}
                    onChange={(e) => setNewTask({ ...newTask, service: e.target.value })}
                    className="w-full text-xs px-2.5 py-2 rounded-lg bg-surface-container border border-outline-variant/30 focus:border-primary focus:outline-none text-on-surface"
                  >
                    {SERVICES_LIST.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">Assigned Staff</label>
                  <select
                    value={newTask.assignedTo}
                    onChange={(e) => setNewTask({ ...newTask, assignedTo: e.target.value })}
                    className="w-full text-xs px-2.5 py-2 rounded-lg bg-surface-container border border-outline-variant/30 focus:border-primary focus:outline-none text-on-surface"
                  >
                    {TEAM_MEMBERS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">Due Date</label>
                  <input
                    type="date"
                    value={newTask.dueDate}
                    onChange={(e) => setNewTask({ ...newTask, dueDate: e.target.value })}
                    className="w-full text-xs px-2.5 py-1.5 rounded-lg bg-surface-container border border-outline-variant/30 focus:border-primary focus:outline-none text-on-surface"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">Priority</label>
                  <select
                    value={newTask.priority}
                    onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })}
                    className="w-full text-xs px-2.5 py-2 rounded-lg bg-surface-container border border-outline-variant/30 focus:border-primary focus:outline-none text-on-surface"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">Notes / Instructions</label>
                <textarea
                  rows={2}
                  value={newTask.notes}
                  onChange={(e) => setNewTask({ ...newTask, notes: e.target.value })}
                  placeholder="Specific requirements or guidance..."
                  className="w-full text-xs px-3 py-2 rounded-lg bg-surface-container border border-outline-variant/30 focus:border-primary focus:outline-none text-on-surface resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={() => setShowAddTaskModal(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-outline-variant/40 text-xs font-semibold text-secondary hover:text-on-surface hover:bg-surface-container transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-primary hover:bg-primary-container text-on-primary text-xs font-bold uppercase tracking-wider transition shadow-xs"
                >
                  Save Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
