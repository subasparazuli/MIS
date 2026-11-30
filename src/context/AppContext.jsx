import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { authApi, stateApi, setAuthToken } from '../api/client';
import {
  initialCurrentUser,
  sampleUsers,
  initialServices,
  initialClients,
  initialPendingTasks,
  initialTeamCommunications,
  initialNotProcessedItems,
  initialDeadlineApproachingTasks,
  initialIssueTokens,
  initialBasRecords,
  initialPayRuns,
  initialPayslips,
  initialPayslipTracking,
  initialDaspClients
} from '../data/mockData';

const AppContext = createContext();

function safeReadStorage(key, fallback) {
  try {
    const saved = safeReadStringStorage(key, null);
    if (saved === null) return fallback;
    return JSON.parse(saved);
  } catch {
    return fallback;
  }
}

function safeReadStringStorage(key, fallback) {
  try {
    const saved = safeReadStringStorage(key, null);
    return saved !== null ? saved : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteStorage(key, value) {
  try {
    safeWriteStorage(key, value);
  } catch {
    // ignore storage quota or privacy-mode errors
  }
}

function safeWriteStringStorage(key, value) {
  try {
    safeWriteStringStorage(key, String(value));
  } catch {
    // ignore storage quota or privacy-mode errors
  }
}

// Clean up old legacy keys if present
try {
  ['lp_clients', 'lp_workflows', 'lp_wip', 'lp_invoices', 'mis_v2_payslip_tracking', 'mis_v2_bas_records', 'mis_v2_super_batches', 'mis_v2_super_allocations'].forEach((k) => localStorage.removeItem(k));
  const u = safeReadStringStorage('mis_v2_current_user', null);
  if (u && (u.includes('Elena') || u.includes('Liam'))) {
    localStorage.removeItem('mis_v2_current_user');
  }
  const com = safeReadStringStorage('mis_v3_team_communications', null);
  if (com && (com.includes('Elena') || com.includes('Liam') || com.includes('Rachel') || com.includes('Superannuation') || com.includes('AustralianSuper'))) {
    localStorage.removeItem('mis_v3_team_communications');
  }
  const tsk = safeReadStringStorage('mis_v3_pending_tasks', null);
  if (tsk && (tsk.includes('Elena') || tsk.includes('Liam') || tsk.includes('Rachel') || tsk.includes('Superannuation'))) {
    localStorage.removeItem('mis_v3_pending_tasks');
  }
} catch {
  // ignore
}

export function AppProvider({ children }) {
  // Authentication & Role State
  const [currentUser, setCurrentUser] = useState(() => safeReadStorage('mis_v2_current_user', initialCurrentUser));

  // Services State (Default services without superannuation + dynamically added service types)
  const [services, setServices] = useState(() => {
    const saved = safeReadStringStorage('mis_v2_services', null);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter((s) => s.id !== 'superannuation');
          if (!filtered.some((s) => s.id === 'dasp')) {
            const daspSvc = initialServices.find((s) => s.id === 'dasp');
            if (daspSvc) return [...filtered, daspSvc];
          }
          return filtered;
        }
      } catch (e) {}
    }
    return initialServices;
  });

  // Clients State
  const [clients, setClients] = useState(() => {
    const saved = safeReadStringStorage('mis_v3_clients', null);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length >= 50) return parsed;
      } catch (e) {}
    }
    return initialClients;
  });

  const [selectedClientId, setSelectedClientId] = useState(() => safeReadStringStorage('mis_v2_selected_client_id', 'CL-201'));

  // Flag Signs State: 1. Not Processed
  const [notProcessedItems, setNotProcessedItems] = useState(() => safeReadStorage('mis_v2_not_processed', initialNotProcessedItems));

  // Flag Signs State: 2. Deadline Approaching Tasks
  const [deadlineApproachingTasks, setDeadlineApproachingTasks] = useState(() => safeReadStorage('mis_v2_deadlines', initialDeadlineApproachingTasks));

  // Flag Signs State: 3. Issue Tokens
  const [issueTokens, setIssueTokens] = useState(() => safeReadStorage('mis_v2_issue_tokens', initialIssueTokens));

  // Quick View: 1. Pending Tasks / Works
  const [pendingTasks, setPendingTasks] = useState(() => safeReadStorage('mis_v3_pending_tasks', initialPendingTasks));

  // Quick View: 2. Team Communications
  const [teamCommunications, setTeamCommunications] = useState(() => safeReadStorage('mis_v3_team_communications', initialTeamCommunications));

  // DASP Clients State
  const [daspClients, setDaspClients] = useState(() => {
    const saved = safeReadStringStorage('mis_v3_dasp_clients', null);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    return initialDaspClients;
  });

  // BAS Records State (247 client tracking sheet)
  const [basRecords, setBasRecords] = useState(() => {
    const saved = safeReadStringStorage('mis_v3_bas_records', null);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].clientName !== undefined) {
          return parsed;
        }
      } catch (e) {}
    }
    return initialBasRecords;
  });

  // BAS Report Selection: Year and Month
  const [basReportYear, setBasReportYearState] = useState(() => {
    const saved = safeReadStringStorage('mis_bas_report_year', null);
    return saved ? parseInt(saved, 10) : 2021;
  });

  const [basReportMonth, setBasReportMonthState] = useState(() => {
    const saved = safeReadStringStorage('mis_bas_report_month', null);
    return saved ? parseInt(saved, 10) : 9; // 9 = September
  });

  const setBasReportYear = (yr) => {
    const val = parseInt(yr, 10);
    setBasReportYearState(val);
    safeWriteStringStorage('mis_bas_report_year', val.toString());
  };

  const setBasReportMonth = (m) => {
    const val = parseInt(m, 10);
    setBasReportMonthState(val);
    safeWriteStringStorage('mis_bas_report_month', val.toString());
  };

  // Monthly BAS Store: { [periodKey 'YYYY-MM']: { [recordId]: { periodStatus, basStatus, remarks, responsible, priority } } }
  const [monthlyBasStore, setMonthlyBasStore] = useState(() => {
    const saved = safeReadStringStorage('mis_v3_bas_monthly_store', null);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      } catch (e) {}
    }
    const initialMap = {};
    initialBasRecords.forEach((r) => {
      initialMap[r.id] = {
        periodStatus: r.basSep21 || '',
        basStatus: r.basStatus || 'In progress',
        remarks: r.remarks || '',
        responsible: r.responsible || '',
        priority: r.priority || 'Med'
      };
    });
    return { '2021-09': initialMap };
  });

  // Yearly Company Tax Return Store: { [yearStr 'YYYY']: { [recordId]: 'Submitted' | 'Not Submitted' } }
  const [yearlyCompanyTaxReturnStore, setYearlyCompanyTaxReturnStore] = useState(() => {
    const saved = safeReadStringStorage('mis_v3_company_tax_return_yearly', null);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      } catch (e) {}
    }
    return {};
  });

  // Custom Columns for BAS Table
  const [basCustomColumns, setBasCustomColumns] = useState(() => {
    const saved = safeReadStringStorage('mis_v3_bas_custom_columns', null);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    return [];
  });

  // Yearly Custom Column Values Store: { [yearStr]: { [recordId]: { [colId]: value } } }
  const [yearlyBasCustomStore, setYearlyBasCustomStore] = useState(() => {
    const saved = safeReadStringStorage('mis_v3_bas_yearly_custom_store', null);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch (e) {}
    }
    return {};
  });

  // Recently Added Values for BAS Dropdowns
  const [recentBasResponsibles, setRecentBasResponsibles] = useState(() => safeReadStorage('mis_recent_bas_responsibles', []));
  const [recentBasPriorities, setRecentBasPriorities] = useState(() => safeReadStorage('mis_recent_bas_priorities', []));
  const [recentBasStatuses, setRecentBasStatuses] = useState(() => safeReadStorage('mis_recent_bas_statuses', []));
  const [recentBasSep21, setRecentBasSep21] = useState(() => safeReadStorage('mis_recent_bas_sep21', []));

  const addRecentBasResponsible = (val) => {
    if (!val || !val.trim()) return;
    const trimmed = val.trim();
    setRecentBasResponsibles((prev) => {
      if (prev.includes(trimmed)) return prev;
      const updated = [trimmed, ...prev];
      safeWriteStorage('mis_recent_bas_responsibles', updated);
      return updated;
    });
  };

  const addRecentBasPriority = (val) => {
    if (!val || !val.trim()) return;
    const trimmed = val.trim();
    setRecentBasPriorities((prev) => {
      if (prev.includes(trimmed)) return prev;
      const updated = [trimmed, ...prev];
      safeWriteStorage('mis_recent_bas_priorities', updated);
      return updated;
    });
  };

  const addRecentBasStatus = (val) => {
    if (!val || !val.trim()) return;
    const trimmed = val.trim();
    setRecentBasStatuses((prev) => {
      if (prev.includes(trimmed)) return prev;
      const updated = [trimmed, ...prev];
      safeWriteStorage('mis_recent_bas_statuses', updated);
      return updated;
    });
  };

  const addRecentBasSep21 = (val) => {
    if (!val || !val.trim()) return;
    const trimmed = val.trim();
    setRecentBasSep21((prev) => {
      if (prev.includes(trimmed)) return prev;
      const updated = [trimmed, ...prev];
      safeWriteStorage('mis_recent_bas_sep21', updated);
      return updated;
    });
  };

  // Payslip & Pay Runs State
  const [payRuns, setPayRuns] = useState(() => safeReadStorage('mis_v2_pay_runs', initialPayRuns));

  const [payslips, setPayslips] = useState(() => safeReadStorage('mis_v2_payslips', initialPayslips));

  // Payslip Tracking State (exact spreadsheet tracking table with updates, emails, etc.)
  const [payslipTracking, setPayslipTracking] = useState(() => {
    const saved = safeReadStringStorage('mis_v3_payslip_tracking', null);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].updates !== undefined) {
          return parsed;
        }
      } catch (e) {}
    }
    return initialPayslipTracking;
  });

  // Recently Added Custom Dropdown Values
  const [recentPayrunPeriods, setRecentPayrunPeriods] = useState(() => safeReadStorage('mis_recent_payrun_periods', []));

  const [recentNotes, setRecentNotes] = useState(() => safeReadStorage('mis_recent_notes', []));

  const addRecentPayrunPeriod = (val) => {
    if (!val || !val.trim()) return;
    const trimmed = val.trim();
    setRecentPayrunPeriods((prev) => {
      if (prev.includes(trimmed)) return prev;
      const updated = [trimmed, ...prev];
      safeWriteStorage('mis_recent_payrun_periods', updated);
      return updated;
    });
  };

  const addRecentNote = (val) => {
    if (!val || !val.trim()) return;
    const trimmed = val.trim();
    setRecentNotes((prev) => {
      if (prev.includes(trimmed)) return prev;
      const updated = [trimmed, ...prev];
      safeWriteStorage('mis_recent_notes', updated);
      return updated;
    });
  };

  // Navigation & Interactive UI state
  const [activeModal, setActiveModal] = useState(null);
  const [authModalView, setAuthModalView] = useState('login');
  const [isLoggedOutGate, setIsLoggedOutGate] = useState(false);
  const [selectedPayslip, setSelectedPayslip] = useState(null);
  const [selectedBas, setSelectedBas] = useState(null);
  const [period, setPeriod] = useState("Q3 FY24 (Jan - Mar)");
  const [globalSearch, setGlobalSearch] = useState("");
  const [toast, setToast] = useState(null);

  const openAuthModal = (view = 'login') => {
    setAuthModalView(view);
    setActiveModal('auth');
  };

  // Sidebar Visibility State (Show/Hide)
  const [sidebarVisible, setSidebarVisible] = useState(() => safeReadStorage('mis_sidebar_visible', true));

  const toggleSidebar = () => {
    setSidebarVisible((prev) => {
      const next = !prev;
      safeWriteStorage('mis_sidebar_visible', next);
      return next;
    });
  };

  const isHydratedRef = useRef(false);
  const lastSyncedRef = useRef({});

  const syncKeyToServer = (key, value) => {
    if (!isHydratedRef.current) return;
    const serialized = JSON.stringify(value);
    if (lastSyncedRef.current[key] === serialized) return;
    lastSyncedRef.current[key] = serialized;
    stateApi.saveKey(key, value).catch(() => {
      // Offline / API unavailable: localStorage remains as fallback cache
    });
  };

  useEffect(() => {
    let active = true;
    stateApi
      .bootstrap()
      .then((res) => {
        if (!active || !res?.state) return;
        const s = res.state;
        const markSynced = (key, val) => {
          lastSyncedRef.current[key] = JSON.stringify(val);
        };

        if (res.user) setCurrentUser(res.user);
        if (Array.isArray(s.services)) { setServices(s.services); markSynced('services', s.services); }
        if (Array.isArray(s.clients)) { setClients(s.clients); markSynced('clients', s.clients); }
        if (typeof s.selected_client_id === 'string') { setSelectedClientId(s.selected_client_id); markSynced('selected_client_id', s.selected_client_id); }
        if (Array.isArray(s.not_processed)) { setNotProcessedItems(s.not_processed); markSynced('not_processed', s.not_processed); }
        if (Array.isArray(s.deadlines)) { setDeadlineApproachingTasks(s.deadlines); markSynced('deadlines', s.deadlines); }
        if (Array.isArray(s.issue_tokens)) { setIssueTokens(s.issue_tokens); markSynced('issue_tokens', s.issue_tokens); }
        if (Array.isArray(s.pending_tasks)) { setPendingTasks(s.pending_tasks); markSynced('pending_tasks', s.pending_tasks); }
        if (Array.isArray(s.team_communications)) { setTeamCommunications(s.team_communications); markSynced('team_communications', s.team_communications); }
        if (Array.isArray(s.dasp_clients)) { setDaspClients(s.dasp_clients); markSynced('dasp_clients', s.dasp_clients); }
        if (Array.isArray(s.bas_records)) { setBasRecords(s.bas_records); markSynced('bas_records', s.bas_records); }
        if (typeof s.bas_report_year === 'number') { setBasReportYearState(s.bas_report_year); markSynced('bas_report_year', s.bas_report_year); }
        if (typeof s.bas_report_month === 'number') { setBasReportMonthState(s.bas_report_month); markSynced('bas_report_month', s.bas_report_month); }
        if (s.bas_monthly_store && typeof s.bas_monthly_store === 'object') { setMonthlyBasStore(s.bas_monthly_store); markSynced('bas_monthly_store', s.bas_monthly_store); }
        if (s.company_tax_return_yearly && typeof s.company_tax_return_yearly === 'object') { setYearlyCompanyTaxReturnStore(s.company_tax_return_yearly); markSynced('company_tax_return_yearly', s.company_tax_return_yearly); }
        if (Array.isArray(s.bas_custom_columns)) { setBasCustomColumns(s.bas_custom_columns); markSynced('bas_custom_columns', s.bas_custom_columns); }
        if (s.bas_yearly_custom_store && typeof s.bas_yearly_custom_store === 'object') { setYearlyBasCustomStore(s.bas_yearly_custom_store); markSynced('bas_yearly_custom_store', s.bas_yearly_custom_store); }
        if (Array.isArray(s.recent_bas_responsibles)) { setRecentBasResponsibles(s.recent_bas_responsibles); markSynced('recent_bas_responsibles', s.recent_bas_responsibles); }
        if (Array.isArray(s.recent_bas_priorities)) { setRecentBasPriorities(s.recent_bas_priorities); markSynced('recent_bas_priorities', s.recent_bas_priorities); }
        if (Array.isArray(s.recent_bas_statuses)) { setRecentBasStatuses(s.recent_bas_statuses); markSynced('recent_bas_statuses', s.recent_bas_statuses); }
        if (Array.isArray(s.recent_bas_sep21)) { setRecentBasSep21(s.recent_bas_sep21); markSynced('recent_bas_sep21', s.recent_bas_sep21); }
        if (Array.isArray(s.pay_runs)) { setPayRuns(s.pay_runs); markSynced('pay_runs', s.pay_runs); }
        if (Array.isArray(s.payslips)) { setPayslips(s.payslips); markSynced('payslips', s.payslips); }
        if (Array.isArray(s.payslip_tracking)) { setPayslipTracking(s.payslip_tracking); markSynced('payslip_tracking', s.payslip_tracking); }
        if (Array.isArray(s.recent_payrun_periods)) { setRecentPayrunPeriods(s.recent_payrun_periods); markSynced('recent_payrun_periods', s.recent_payrun_periods); }
        if (Array.isArray(s.recent_notes)) { setRecentNotes(s.recent_notes); markSynced('recent_notes', s.recent_notes); }
        if (typeof s.sidebar_visible === 'boolean') { setSidebarVisible(s.sidebar_visible); markSynced('sidebar_visible', s.sidebar_visible); }
      })
      .catch(() => {
        // Fallback to localStorage / initial seed if API server is offline
      })
      .finally(() => {
        if (active) {
          setTimeout(() => {
            isHydratedRef.current = true;
          }, 0);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Sync to LocalStorage & Node API
  useEffect(() => {
    safeWriteStorage('mis_v2_current_user', currentUser);
  }, [currentUser]);

  useEffect(() => {
    safeWriteStorage('mis_v2_services', services);
    syncKeyToServer('services', services);
  }, [services]);

  useEffect(() => {
    safeWriteStorage('mis_v3_clients', clients);
    syncKeyToServer('clients', clients);
  }, [clients]);

  useEffect(() => {
    safeWriteStringStorage('mis_v2_selected_client_id', selectedClientId);
    syncKeyToServer('selected_client_id', selectedClientId);
  }, [selectedClientId]);

  useEffect(() => {
    safeWriteStorage('mis_v2_not_processed', notProcessedItems);
    syncKeyToServer('not_processed', notProcessedItems);
  }, [notProcessedItems]);

  useEffect(() => {
    safeWriteStorage('mis_v2_deadlines', deadlineApproachingTasks);
    syncKeyToServer('deadlines', deadlineApproachingTasks);
  }, [deadlineApproachingTasks]);

  useEffect(() => {
    safeWriteStorage('mis_v2_issue_tokens', issueTokens);
    syncKeyToServer('issue_tokens', issueTokens);
  }, [issueTokens]);

  useEffect(() => {
    safeWriteStorage('mis_v3_bas_records', basRecords);
    syncKeyToServer('bas_records', basRecords);
  }, [basRecords]);

  useEffect(() => {
    safeWriteStorage('mis_v2_pay_runs', payRuns);
    syncKeyToServer('pay_runs', payRuns);
  }, [payRuns]);

  useEffect(() => {
    safeWriteStorage('mis_v2_payslips', payslips);
    syncKeyToServer('payslips', payslips);
  }, [payslips]);

  useEffect(() => {
    safeWriteStorage('mis_v3_payslip_tracking', payslipTracking);
    syncKeyToServer('payslip_tracking', payslipTracking);
  }, [payslipTracking]);

  useEffect(() => { syncKeyToServer('pending_tasks', pendingTasks); }, [pendingTasks]);
  useEffect(() => { syncKeyToServer('team_communications', teamCommunications); }, [teamCommunications]);
  useEffect(() => { syncKeyToServer('dasp_clients', daspClients); }, [daspClients]);
  useEffect(() => { syncKeyToServer('bas_report_year', basReportYear); }, [basReportYear]);
  useEffect(() => { syncKeyToServer('bas_report_month', basReportMonth); }, [basReportMonth]);
  useEffect(() => { syncKeyToServer('bas_monthly_store', monthlyBasStore); }, [monthlyBasStore]);
  useEffect(() => { syncKeyToServer('company_tax_return_yearly', yearlyCompanyTaxReturnStore); }, [yearlyCompanyTaxReturnStore]);
  useEffect(() => { syncKeyToServer('bas_custom_columns', basCustomColumns); }, [basCustomColumns]);
  useEffect(() => { syncKeyToServer('bas_yearly_custom_store', yearlyBasCustomStore); }, [yearlyBasCustomStore]);
  useEffect(() => { syncKeyToServer('recent_bas_responsibles', recentBasResponsibles); }, [recentBasResponsibles]);
  useEffect(() => { syncKeyToServer('recent_bas_priorities', recentBasPriorities); }, [recentBasPriorities]);
  useEffect(() => { syncKeyToServer('recent_bas_statuses', recentBasStatuses); }, [recentBasStatuses]);
  useEffect(() => { syncKeyToServer('recent_bas_sep21', recentBasSep21); }, [recentBasSep21]);
  useEffect(() => { syncKeyToServer('recent_payrun_periods', recentPayrunPeriods); }, [recentPayrunPeriods]);
  useEffect(() => { syncKeyToServer('recent_notes', recentNotes); }, [recentNotes]);
  useEffect(() => { syncKeyToServer('sidebar_visible', sidebarVisible); }, [sidebarVisible]);

  // Toast notification helper
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 3500);
  };

  // Auth & Role Handlers (backed by Node API)
  const login = async (email, password) => {
    try {
      const res = await authApi.login({ email, password });
      setAuthToken(res.token);
      setCurrentUser(res.user);
      setIsLoggedOutGate(false);
      showToast(`Signed in as ${res.user.name}.`);
      setActiveModal(null);
      return { ok: true, user: res.user };
    } catch (err) {
      const msg = err?.message || 'Invalid credentials.';
      showToast(msg, 'error');
      return { ok: false, error: msg };
    }
  };

  const signup = async ({ name, email, password, confirmPassword }) => {
    try {
      const res = await authApi.signup({ name, email, password, confirmPassword });
      setAuthToken(res.token);
      setCurrentUser(res.user);
      setIsLoggedOutGate(false);
      return { ok: true, user: res.user };
    } catch (err) {
      const msg = err?.message || 'Unable to create account.';
      showToast(msg, 'error');
      return { ok: false, error: msg };
    }
  };

  const ssoLogin = async (email) => {
    try {
      const res = await authApi.sso({ email });
      setAuthToken(res.token);
      setCurrentUser(res.user);
      setIsLoggedOutGate(false);
      showToast(`Signed in with SSO as ${res.user.name}.`);
      setActiveModal(null);
      return { ok: true, user: res.user };
    } catch (err) {
      const msg = err?.message || 'SSO login failed.';
      showToast(msg, 'error');
      return { ok: false, error: msg };
    }
  };

  const resetPassword = async ({ email, newPassword, confirmPassword }) => {
    try {
      await authApi.resetPassword({ email, newPassword, confirmPassword });
      showToast('Password updated. You can now sign in.');
      return { ok: true };
    } catch (err) {
      const msg = err?.message || 'Unable to reset password.';
      showToast(msg, 'error');
      return { ok: false, error: msg };
    }
  };

  const changePassword = async ({ currentPassword, newPassword, confirmPassword }) => {
    try {
      await authApi.changePassword({ currentPassword, newPassword, confirmPassword });
      showToast('Password changed successfully.');
      return { ok: true };
    } catch (err) {
      const msg = err?.message || 'Unable to change password.';
      showToast(msg, 'error');
      return { ok: false, error: msg };
    }
  };

  const logout = () => {
    setAuthToken(null);
    setCurrentUser({
      id: "GUEST",
      name: "Guest User",
      email: "guest@apexledger.com.au",
      role: "User",
      title: "Visitor (Read-Only)",
      phone: "-",
      avatar: "GU"
    });
    setIsLoggedOutGate(true);
    setSidebarVisible(true);
    setAuthModalView('login');
    setActiveModal('auth');
  };

  // Dynamic Service Types Handlers
  const addServiceType = (newService) => {
    const serviceSlug = newService.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const serviceObj = {
      id: `svc-${serviceSlug}-${Date.now().toString().slice(-4)}`,
      name: newService.name,
      shortName: newService.shortName || newService.name,
      path: `/services/${serviceSlug}`,
      icon: newService.icon || 'star',
      description: newService.description || 'Custom firm advisory and compliance service.',
      category: newService.category || 'Advisory',
      frequency: newService.frequency || 'Ad-Hoc / Quarterly',
      activeClientsCount: 0,
      unprocessedCount: 0,
      deadlineCount: 0,
      isDefault: false
    };

    setServices((prev) => [...prev, serviceObj]);
    showToast(`Service "${serviceObj.name}" added to Services list.`);
    setActiveModal(null);
  };

  const deleteServiceType = (serviceId) => {
    setServices((prev) => prev.filter((s) => s.id !== serviceId));
    showToast("Service removed from catalog.");
  };

  // Clients Handlers
  const addClient = (newClient) => {
    const fullClient = {
      id: `CL-${Math.floor(200 + Math.random() * 800)}`,
      status: "Active",
      flagsCount: 0,
      unresolvedTokensCount: 0,
      activeServices: newClient.activeServices || ["bas", "payslip"],
      lodgementCycle: newClient.lodgementCycle || "Quarterly",
      gstBasis: newClient.gstBasis || "Accruals",
      payrollFrequency: newClient.payrollFrequency || "Fortnightly",
      employeeCount: parseInt(newClient.employeeCount, 10) || 1,
      dataLinkType: newClient.dataLinkType || "Without Data Link",
      leadPartner: currentUser.name || "Manoj Khanal, CA",
      software: newClient.software || "Quickbook",
      ...newClient
    };
    setClients((prev) => [fullClient, ...prev]);

    // Also add to tracking table
    const newTrackingRow = {
      id: `PT-${Date.now().toString().slice(-4)}`,
      clientId: fullClient.id,
      software: fullClient.software,
      company: fullClient.name,
      updates: '',
      payrunPeriod: fullClient.payrollFrequency,
      superStatus: '',
      payslipStatus: '',
      notes: 'Fixed until said',
      processed: 'Next week',
      email: fullClient.contactEmail || '',
      cc: fullClient.contactCc || ''
    };
    setPayslipTracking((prev) => [newTrackingRow, ...prev]);

    showToast(`Client "${fullClient.name}" created and added to tracking table.`);
    setActiveModal(null);
  };

  const updateClient = (updated) => {
    setClients((prev) => prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)));
    if (updated.payrollFrequency) {
      const cleanName = (updated.name || '').trim().toLowerCase();
      setPayslipTracking((prev) =>
        prev.map((row) =>
          row.clientId === updated.id ||
          (cleanName && row.company && row.company.trim().toLowerCase() === cleanName)
            ? { ...row, payrunPeriod: updated.payrollFrequency }
            : row
        )
      );
    }
    showToast(`Client "${updated.name}" updated.`);
  };

  const ensureClientForName = (name, preferredId = null) => {
    if (preferredId) {
      const byId = clients.find((c) => c.id === preferredId);
      if (byId) return byId;
    }
    const cleanName = (name || '').trim().toLowerCase();
    if (cleanName) {
      const exact = clients.find((c) => (c.name || '').trim().toLowerCase() === cleanName);
      if (exact) return exact;
      const partial = clients.find(
        (c) =>
          (c.name || '').trim().toLowerCase().includes(cleanName) ||
          cleanName.includes((c.name || '').trim().toLowerCase())
      );
      if (partial) return partial;
    }
    const newClient = {
      id: preferredId || `CL-${Date.now().toString().slice(-5)}`,
      name: (name || 'New Client').trim(),
      abn: '',
      entityType: 'Pty Ltd',
      software: 'Quickbook',
      status: 'Active',
      flagsCount: 0,
      unresolvedTokensCount: 0,
      activeServices: ['bas', 'payslip'],
      lodgementCycle: 'Quarterly',
      gstBasis: 'Accruals',
      payrollFrequency: 'Fortnightly',
      employeeCount: 1,
      dataLinkType: 'Without Data Link',
      leadPartner: currentUser.name || 'Manoj Khanal, CA',
      contactEmail: '',
      contactCc: ''
    };
    setClients((prev) => [newClient, ...prev]);
    return newClient;
  };

  const isClientDataLinked = (clientId, clientName) => {
    let found = null;
    if (clientId) {
      found = clients.find((c) => c.id === clientId);
    }
    if (!found && clientName) {
      const clean = clientName.trim().toLowerCase();
      found = clients.find((c) => (c.name || '').trim().toLowerCase() === clean);
    }
    return found?.dataLinkType === 'With Data Link';
  };

  // Flag Signs Actions: Not Processed
  const markItemProcessed = (itemId) => {
    setNotProcessedItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, status: 'Processed', stage: 'Completed & Verified' } : item))
    );
    showToast(`Flag sign item resolved & marked as processed.`);
  };

  const addNotProcessedItem = (item) => {
    const newItem = {
      id: `NP-${Date.now().toString().slice(-4)}`,
      status: "Not Processed",
      daysRemaining: 7,
      priority: "Medium",
      assignedTo: currentUser.name || "Manoj Khanal, CA",
      ...item
    };
    setNotProcessedItems((prev) => [newItem, ...prev]);
    showToast(`Added to Not Processed items queue.`);
  };

  // Flag Signs Actions: Deadline Tasks
  const completeDeadlineTask = (taskId) => {
    setDeadlineApproachingTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, completed: true, countdown: 'Completed' } : t))
    );
    showToast(`Deadline task marked completed.`);
  };

  const addDeadlineTask = (task) => {
    const newTask = {
      id: `DL-${Date.now().toString().slice(-4)}`,
      priority: "Urgent",
      assignedTo: currentUser.name || "Manoj Khanal, CA",
      completed: false,
      ...task
    };
    setDeadlineApproachingTasks((prev) => [newTask, ...prev]);
    showToast(`Urgent deadline task logged.`);
  };

  // Flag Signs Actions: Issue Tokens
  const resolveIssueToken = (tokenId, notes = "Verified and resolved in portal") => {
    setIssueTokens((prev) =>
      prev.map((t) => (t.id === tokenId ? { ...t, status: 'Resolved', resolutionNotes: notes, resolvedAt: new Date().toLocaleDateString() } : t))
    );
    // Also resolve in teamCommunications if matched
    setTeamCommunications((prev) =>
      prev.map((c) => (c.id === tokenId || (c.content && c.content.includes(tokenId)) ? { ...c, status: 'Resolved' } : c))
    );
    showToast(`Issue token ${tokenId} resolved.`);
  };

  const addIssueToken = (token) => {
    const newToken = {
      id: `TKN-${Math.floor(1000 + Math.random() * 9000)}`,
      status: "Unresolved",
      severity: token.severity || "Warning",
      reportedDate: new Date().toISOString().split('T')[0],
      ...token
    };
    setIssueTokens((prev) => [newToken, ...prev]);

    // Also mirror to Team Communications as an Issue
    const newCom = {
      id: `COM-${Date.now().toString().slice(-4)}`,
      author: {
        name: currentUser.name,
        role: currentUser.role,
        avatar: currentUser.avatar
      },
      type: "Issue",
      content: `${token.title || 'Compliance Discrepancy'}: ${token.description || token.category || ''}`,
      createdAt: 'Just now',
      clientTag: token.clientId ? { id: token.clientId, name: token.clientName || '' } : null,
      taskTag: null,
      mentions: [],
      isStatusRelated: true,
      status: 'Open',
      severity: token.severity || 'Warning',
      category: token.category || 'General',
      responses: []
    };
    setTeamCommunications((prev) => [newCom, ...prev]);
    showToast(`Issue token ${newToken.id} logged to Quick View.`);
    setActiveModal(null);
  };

  // Quick View: Pending Tasks Actions
  const updatePendingTaskField = (taskId, field, value) => {
    setPendingTasks((prev) => {
      const updated = prev.map((t) => (t.id === taskId ? { ...t, [field]: value } : t));
      safeWriteStorage('mis_v3_pending_tasks', updated);
      return updated;
    });
  };

  const completePendingTask = (taskId) => {
    setPendingTasks((prev) => {
      const updated = prev.map((t) => (t.id === taskId ? { ...t, status: t.status === 'Completed' ? 'Pending' : 'Completed' } : t));
      safeWriteStorage('mis_v3_pending_tasks', updated);
      return updated;
    });
    showToast(`Task status toggled.`);
  };

  const addPendingTask = (taskData) => {
    const newTask = {
      id: `TSK-${Math.floor(100 + Math.random() * 900)}`,
      task: taskData.task || 'New Task',
      clientId: taskData.clientId || '',
      clientName: taskData.clientName || 'General Practice',
      service: taskData.service || 'General',
      assignedTo: taskData.assignedTo || currentUser.name,
      dueDate: taskData.dueDate || new Date().toISOString().split('T')[0],
      priority: taskData.priority || 'Medium',
      status: taskData.status || 'Pending',
      notes: taskData.notes || ''
    };
    setPendingTasks((prev) => {
      const updated = [newTask, ...prev];
      safeWriteStorage('mis_v3_pending_tasks', updated);
      return updated;
    });
    showToast(`Task "${newTask.task}" added.`);
  };

  const deletePendingTask = (taskId) => {
    setPendingTasks((prev) => {
      const updated = prev.filter((t) => t.id !== taskId);
      safeWriteStorage('mis_v3_pending_tasks', updated);
      return updated;
    });
    showToast('Task removed.');
  };

  // Quick View: Team Communications Actions
  const addTeamCommunication = (comData) => {
    const newCom = {
      id: `COM-${Date.now().toString().slice(-4)}`,
      author: {
        name: currentUser.name,
        role: currentUser.role,
        avatar: currentUser.avatar
      },
      type: comData.type || 'Comment',
      content: (comData.content || '').trim(),
      createdAt: 'Just now',
      clientTag: comData.clientTag || null,
      taskTag: comData.taskTag || null,
      serviceTag: comData.serviceTag || null,
      mentions: comData.mentions || [],
      isStatusRelated: comData.isStatusRelated !== undefined ? comData.isStatusRelated : (comData.type !== 'Comment'),
      status: comData.status || 'Open',
      severity: comData.severity || 'Normal',
      category: comData.category || 'General',
      responses: []
    };
    setTeamCommunications((prev) => {
      const updated = [newCom, ...prev];
      safeWriteStorage('mis_v3_team_communications', updated);
      return updated;
    });
    showToast('Posted message to Team Communications.');
  };

  const addCommunicationReply = (communicationId, { content, statusChange }) => {
    setTeamCommunications((prev) => {
      const updated = prev.map((com) => {
        if (com.id === communicationId) {
          const newReply = {
            id: `RESP-${Date.now().toString().slice(-4)}`,
            author: {
              name: currentUser.name,
              role: currentUser.role,
              avatar: currentUser.avatar
            },
            content: content.trim(),
            createdAt: 'Just now',
            statusChange: statusChange || null
          };
          return {
            ...com,
            status: statusChange || com.status,
            responses: [...(com.responses || []), newReply]
          };
        }
        return com;
      });
      safeWriteStorage('mis_v3_team_communications', updated);
      return updated;
    });
    showToast('Response posted to thread.');
  };

  const updateCommunicationStatus = (communicationId, newStatus) => {
    setTeamCommunications((prev) => {
      const updated = prev.map((com) => {
        if (com.id === communicationId) {
          return { ...com, status: newStatus };
        }
        return com;
      });
      safeWriteStorage('mis_v3_team_communications', updated);
      return updated;
    });
    showToast(`Communication status updated to ${newStatus}.`);
  };

  const getServiceNotifications = (serviceKey, clientId, clientName) => {
    const cleanName = (clientName || '').trim().toLowerCase();
    const svcKey = (serviceKey || '').trim().toLowerCase();

    return teamCommunications.filter((com) => {
      if (com.status === 'Resolved') return false;
      if (!com.mentions || com.mentions.length === 0) return false;
      if (!com.clientTag || !com.serviceTag) return false;

      // Check service match
      const tagSvcId = (com.serviceTag.id || '').toLowerCase();
      const tagSvcName = (com.serviceTag.name || '').toLowerCase();
      const serviceMatches =
        tagSvcId === svcKey ||
        (svcKey === 'bas' && (tagSvcId === 'bas' || tagSvcName.includes('bas'))) ||
        (svcKey === 'payslip' && (tagSvcId === 'payslip' || tagSvcName.includes('payslip') || tagSvcName.includes('wage')));
      if (!serviceMatches) return false;

      // Check client match
      const tagClientId = com.clientTag.id;
      const tagClientName = (com.clientTag.name || '').trim().toLowerCase();
      return (
        (clientId && tagClientId && tagClientId === clientId) ||
        (cleanName && tagClientName && tagClientName === cleanName)
      );
    });
  };

  const deleteTeamCommunication = (communicationId) => {
    setTeamCommunications((prev) => {
      const updated = prev.filter((c) => c.id !== communicationId);
      safeWriteStorage('mis_v3_team_communications', updated);
      return updated;
    });
    showToast('Communication deleted.');
  };

  // BAS Monthly Actions & Data Retrieval
  const currentBasPeriodKey = `${basReportYear}-${String(basReportMonth).padStart(2, '0')}`;

  const getBasRecordsForPeriod = (periodKey = currentBasPeriodKey) => {
    const periodData = monthlyBasStore[periodKey];
    const yearKey = String(periodKey).split('-')[0];
    const yearTaxReturns = yearlyCompanyTaxReturnStore[yearKey] || {};
    const yearCustom = yearlyBasCustomStore[yearKey] || {};

    return basRecords.map((base) => {
      const companyTaxReturn = yearTaxReturns[base.id] || 'Not Submitted';
      const customValues = {
        ...(yearCustom[base.id] || {}),
        ...(periodData?.[base.id]?.customFields || {})
      };
      if (periodData && periodData[base.id]) {
        const p = periodData[base.id];
        return {
          ...base,
          responsible: p.responsible !== undefined ? p.responsible : base.responsible,
          priority: p.priority !== undefined ? p.priority : base.priority,
          basSep21: p.periodStatus !== undefined ? p.periodStatus : (periodKey === '2021-09' ? base.basSep21 : ''),
          basStatus: p.basStatus !== undefined ? p.basStatus : (periodKey === '2021-09' ? base.basStatus : 'In progress'),
          remarks: p.remarks !== undefined ? p.remarks : (periodKey === '2021-09' ? base.remarks : ''),
          companyTaxReturn,
          customValues
        };
      }
      if (periodKey === '2021-09') {
        return { ...base, companyTaxReturn, customValues };
      }
      return {
        ...base,
        basSep21: '',
        basStatus: 'In progress',
        remarks: '',
        companyTaxReturn,
        customValues
      };
    });
  };

  const addBasCustomColumn = (colDef) => {
    const newCol = {
      id: `col_${Date.now().toString(36)}`,
      title: (colDef.title || 'New Column').trim(),
      type: colDef.type || 'text',
      scope: colDef.scope || 'monthly',
      options: Array.isArray(colDef.options) ? colDef.options : []
    };
    setBasCustomColumns((prev) => {
      const updated = [...prev, newCol];
      safeWriteStorage('mis_v3_bas_custom_columns', updated);
      return updated;
    });
    showToast(`Added column "${newCol.title}" to BAS report.`);
    return newCol;
  };

  const deleteBasCustomColumn = (colId) => {
    setBasCustomColumns((prev) => {
      const updated = prev.filter((c) => c.id !== colId);
      safeWriteStorage('mis_v3_bas_custom_columns', updated);
      return updated;
    });
    showToast('Custom column removed.');
  };

  const updateBasCustomCell = (scope, periodKey, recordId, colId, value) => {
    if (scope === 'yearly') {
      const yearKey = String(periodKey).split('-')[0];
      setYearlyBasCustomStore((prev) => {
        const yearObj = { ...(prev[yearKey] || {}) };
        const recObj = { ...(yearObj[recordId] || {}), [colId]: value };
        yearObj[recordId] = recObj;
        const updated = { ...prev, [yearKey]: yearObj };
        safeWriteStorage('mis_v3_bas_yearly_custom_store', updated);
        return updated;
      });
    } else {
      setMonthlyBasStore((prev) => {
        const periodObj = { ...(prev[periodKey] || {}) };
        const currentRec = periodObj[recordId] || {};
        const customFields = { ...(currentRec.customFields || {}), [colId]: value };
        periodObj[recordId] = { ...currentRec, customFields };
        const updatedStore = { ...prev, [periodKey]: periodObj };
        safeWriteStorage('mis_v3_bas_monthly_store', updatedStore);
        return updatedStore;
      });
    }
  };

  const updateCompanyTaxReturn = (year, recordId, status) => {
    const yearKey = String(year);
    setYearlyCompanyTaxReturnStore((prev) => {
      const yearObj = { ...(prev[yearKey] || {}) };
      yearObj[recordId] = status;
      const updated = { ...prev, [yearKey]: yearObj };
      safeWriteStorage('mis_v3_company_tax_return_yearly', updated);
      return updated;
    });
  };

  const updateBasPeriodField = (periodKey, recordId, field, value) => {
    // 1. Update monthly store
    setMonthlyBasStore((prev) => {
      const periodObj = { ...(prev[periodKey] || {}) };
      const currentRec = periodObj[recordId] || {};
      periodObj[recordId] = {
        ...currentRec,
        [field === 'basSep21' ? 'periodStatus' : field]: value
      };
      const updatedStore = { ...prev, [periodKey]: periodObj };
      safeWriteStorage('mis_v3_bas_monthly_store', updatedStore);
      return updatedStore;
    });

    // 2. If clientName, responsible, or priority changed, update baseline
    if (['clientName', 'responsible', 'priority'].includes(field)) {
      setBasRecords((prev) => {
        const updated = prev.map((b) => (b.id === recordId ? { ...b, [field]: value } : b));
        safeWriteStorage('mis_v3_bas_records', updated);
        return updated;
      });
    }

    // 3. For 2021-09, keep basRecords in sync
    if (periodKey === '2021-09') {
      setBasRecords((prev) => {
        const updated = prev.map((b) => (b.id === recordId ? { ...b, [field]: value } : b));
        safeWriteStorage('mis_v3_bas_records', updated);
        return updated;
      });
    }
  };

  const updateBasRecordField = (recordId, field, value) => {
    updateBasPeriodField(currentBasPeriodKey, recordId, field, value);
  };

  const deleteBasRecordFromPeriod = (periodKey, recordId) => {
    setBasRecords((prev) => {
      const updated = prev.filter((b) => b.id !== recordId);
      safeWriteStorage('mis_v3_bas_records', updated);
      return updated;
    });
    setMonthlyBasStore((prev) => {
      const periodObj = { ...(prev[periodKey] || {}) };
      delete periodObj[recordId];
      const updatedStore = { ...prev, [periodKey]: periodObj };
      safeWriteStorage('mis_v3_bas_monthly_store', updatedStore);
      return updatedStore;
    });
    showToast('BAS tracking entry removed.');
  };

  const deleteBasRecord = (recordId) => {
    deleteBasRecordFromPeriod(currentBasPeriodKey, recordId);
  };

  const archiveBasRecord = (recordId) => {
    setBasRecords((prev) => {
      const updated = prev.map((b) => (b.id === recordId ? { ...b, archived: true } : b));
      safeWriteStorage('mis_v3_bas_records', updated);
      return updated;
    });
    showToast('Client moved to Archived Clients.');
  };

  const restoreBasRecord = (recordId) => {
    setBasRecords((prev) => {
      const updated = prev.map((b) => (b.id === recordId ? { ...b, archived: false } : b));
      safeWriteStorage('mis_v3_bas_records', updated);
      return updated;
    });
    showToast('Client activated and restored to Active Clients.');
  };

  const lodgeBasWithAto = (basId) => {
    const today = new Date().toISOString().split('T')[0];
    updateBasPeriodField(currentBasPeriodKey, basId, 'basStatus', 'Lodged');
    updateBasPeriodField(currentBasPeriodKey, basId, 'remarks', `Lodged with ATO on ${today}`);
    showToast(`BAS for record ${basId} marked as Lodged.`);
  };

  const addBasRecordToPeriod = (periodKey, basData) => {
    const newId = `BAS-${Date.now().toString().slice(-4)}`;
    const newBas = {
      id: newId,
      ...(basData.clientId !== undefined && { clientId: basData.clientId }),
      clientName: basData.clientName || 'New Client',
      responsible: basData.responsible || '',
      priority: basData.priority || 'Med',
      basSep21: basData.basSep21 || basData.period || '',
      basStatus: basData.basStatus || basData.status || 'In progress',
      remarks: basData.remarks || '',
      ...(basData.period !== undefined && { period: basData.period }),
      ...(basData.quarter !== undefined && { quarter: basData.quarter }),
      ...(basData.label1A_gstOnSales !== undefined && { label1A_gstOnSales: basData.label1A_gstOnSales }),
      ...(basData.label1B_gstOnPurchases !== undefined && { label1B_gstOnPurchases: basData.label1B_gstOnPurchases }),
      ...(basData.labelW2_paygWithheld !== undefined && { labelW2_paygWithheld: basData.labelW2_paygWithheld }),
      ...(basData.totalPayable !== undefined && { totalPayable: basData.totalPayable }),
      ...(basData.status !== undefined && { status: basData.status })
    };
    setBasRecords((prev) => {
      const updated = [newBas, ...prev];
      safeWriteStorage('mis_v3_bas_records', updated);
      return updated;
    });
    setMonthlyBasStore((prev) => {
      const periodObj = { ...(prev[periodKey] || {}) };
      periodObj[newId] = {
        periodStatus: basData.basSep21 || '',
        basStatus: basData.basStatus || 'In progress',
        remarks: basData.remarks || '',
        responsible: basData.responsible || '',
        priority: basData.priority || 'Med'
      };
      const updatedStore = { ...prev, [periodKey]: periodObj };
      safeWriteStorage('mis_v3_bas_monthly_store', updatedStore);
      return updatedStore;
    });
    if (basData.companyTaxReturn) {
      const yearKey = String(periodKey).split('-')[0];
      updateCompanyTaxReturn(yearKey, newId, basData.companyTaxReturn);
    }
    showToast(`BAS entry for ${newBas.clientName} added.`);
    setActiveModal(null);
  };

  const addBasRecord = (basData) => {
    addBasRecordToPeriod(currentBasPeriodKey, basData);
  };

  const rollOverBasMonth = (targetPeriodKey, sourcePeriodKey, copyStatuses = false) => {
    const sourceData = getBasRecordsForPeriod(sourcePeriodKey);
    setMonthlyBasStore((prev) => {
      const targetObj = {};
      sourceData.forEach((rec) => {
        targetObj[rec.id] = {
          responsible: rec.responsible || '',
          priority: rec.priority || 'Med',
          periodStatus: copyStatuses ? rec.basSep21 : '',
          basStatus: copyStatuses ? rec.basStatus : 'In progress',
          remarks: copyStatuses ? rec.remarks : ''
        };
      });
      const updatedStore = { ...prev, [targetPeriodKey]: targetObj };
      safeWriteStorage('mis_v3_bas_monthly_store', updatedStore);
      return updatedStore;
    });
    showToast(`Rolled over ${sourceData.length} client entities to ${targetPeriodKey}.`);
  };

  // Payslip Actions
  const approvePayRun = (payRunId) => {
    setPayRuns((prev) =>
      prev.map((pr) => (pr.id === payRunId ? { ...pr, status: 'Approved', stpStatus: 'Lodged to ATO STP' } : pr))
    );
    setPayslips((prev) =>
      prev.map((ps) => (ps.payRunId === payRunId ? { ...ps, status: 'Approved' } : ps))
    );
    showToast(`Pay run ${payRunId} approved and submitted via STP Phase 2.`);
  };

  const createPayRun = (payRunData) => {
    const newPR = {
      id: `PR-2024-W${Math.floor(10 + Math.random() * 40)}-${Date.now().toString().slice(-3)}`,
      status: "Pending Approval",
      stpStatus: "Pending Lodgement",
      ...payRunData
    };
    setPayRuns((prev) => [newPR, ...prev]);
    showToast(`Pay run ${newPR.id} created.`);
    setActiveModal(null);
  };

  // Payslip Tracking Actions
  const updatePayslipTrackingRow = (rowId, updates) => {
    setPayslipTracking((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, ...updates } : row))
    );
  };

  const updatePayslipTrackingField = (rowId, field, value) => {
    setPayslipTracking((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, [field]: value } : row))
    );
  };

  const addPayslipTrackingRow = (newRow) => {
    const row = {
      id: `PT-${Date.now().toString().slice(-4)}`,
      clientId: `CL-${Math.floor(200 + Math.random() * 800)}`,
      software: 'Quickbook',
      company: 'New Client Company',
      updates: '',
      payrunPeriod: 'Fortnightly',
      superStatus: '',
      payslipStatus: '',
      notes: 'Fixed until said',
      processed: 'Next week',
      email: '',
      cc: '',
      ...newRow
    };
    setPayslipTracking((prev) => [row, ...prev]);
    showToast(`Added new payslip tracking entry for "${row.company}".`);
  };

  const deletePayslipTrackingRow = (rowId) => {
    setPayslipTracking((prev) => prev.filter((r) => r.id !== rowId));
    showToast("Payslip tracking entry permanently deleted.");
  };

  const archivePayslipTrackingRow = (rowId) => {
    setPayslipTracking((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, archived: true } : r))
    );
    showToast("Client moved to Archived Clients.");
  };

  const restorePayslipTrackingRow = (rowId) => {
    setPayslipTracking((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, archived: false } : r))
    );
    showToast("Client activated and restored to Active Clients.");
  };

  // DASP Client Actions
  const addDaspClient = (clientData) => {
    const newItem = {
      id: `DASP-${Date.now().toString().slice(-4)}`,
      name: (clientData.name || 'New Client').trim(),
      status: clientData.status || 'In progress',
      feeStatus: clientData.feeStatus || 'Unpaid'
    };
    setDaspClients((prev) => {
      const updated = [newItem, ...prev];
      safeWriteStorage('mis_v3_dasp_clients', updated);
      return updated;
    });
    showToast(`Added "${newItem.name}" to DASP Client.`);
  };

  const updateDaspClientField = (id, field, value) => {
    setDaspClients((prev) => {
      const updated = prev.map((row) => (row.id === id ? { ...row, [field]: value } : row));
      safeWriteStorage('mis_v3_dasp_clients', updated);
      return updated;
    });
  };

  const deleteDaspClient = (id) => {
    setDaspClients((prev) => {
      const updated = prev.filter((row) => row.id !== id);
      safeWriteStorage('mis_v3_dasp_clients', updated);
      return updated;
    });
    showToast('DASP client removed.');
  };

  // Reset to initial clean data
  const resetAllData = () => {
    setCurrentUser(initialCurrentUser);
    setServices(initialServices);
    setClients(initialClients);
    setSelectedClientId('CL-201');
    setNotProcessedItems(initialNotProcessedItems);
    setDeadlineApproachingTasks(initialDeadlineApproachingTasks);
    setIssueTokens(initialIssueTokens);
    setBasRecords(initialBasRecords);
    setBasReportYearState(2021);
    setBasReportMonthState(9);
    const initialMap = {};
    initialBasRecords.forEach((r) => {
      initialMap[r.id] = {
        periodStatus: r.basSep21 || '',
        basStatus: r.basStatus || 'In progress',
        remarks: r.remarks || '',
        responsible: r.responsible || '',
        priority: r.priority || 'Med'
      };
    });
    setMonthlyBasStore({ '2021-09': initialMap });
    setYearlyCompanyTaxReturnStore({});
    try { localStorage.removeItem('mis_v3_company_tax_return_yearly'); } catch {}
    setPayRuns(initialPayRuns);
    setPayslips(initialPayslips);
    setPayslipTracking(initialPayslipTracking);
    setPendingTasks(initialPendingTasks);
    setTeamCommunications(initialTeamCommunications);
    safeWriteStorage('mis_v3_payslip_tracking', initialPayslipTracking);
    safeWriteStorage('mis_v3_clients', initialClients);
    safeWriteStorage('mis_v3_bas_records', initialBasRecords);
    safeWriteStringStorage('mis_bas_report_year', '2021');
    safeWriteStringStorage('mis_bas_report_month', '9');
    safeWriteStorage('mis_v3_bas_monthly_store', { '2021-09': initialMap });
    safeWriteStorage('mis_v3_pending_tasks', initialPendingTasks);
    safeWriteStorage('mis_v3_team_communications', initialTeamCommunications);
    stateApi.reset().catch(() => {});
    showToast("MIS data reset to clean initial tracking sheet state.");
  };

  // Calculated Flag counts
  const flagCounts = {
    notProcessed: pendingTasks.filter((t) => t.status !== 'Completed').length,
    deadlineApproaching: pendingTasks.filter((t) => (t.priority === 'Critical' || t.priority === 'High') && t.status !== 'Completed').length,
    unresolvedTokens: teamCommunications.filter((c) => c.isStatusRelated && c.status !== 'Resolved').length
  };
  const totalFlagCount = flagCounts.notProcessed + flagCounts.unresolvedTokens;

  const selectedClient = clients.find((c) => c.id === selectedClientId) || clients[0];

  return (
    <AppContext.Provider
      value={{
        // Auth & Role
        currentUser,
        login,
        signup,
        ssoLogin,
        resetPassword,
        changePassword,
        logout,
        sampleUsers,

        // Flag Signs & Operational Controls
        notProcessedItems,
        markItemProcessed,
        addNotProcessedItem,
        deadlineApproachingTasks,
        completeDeadlineTask,
        addDeadlineTask,
        issueTokens,
        resolveIssueToken,
        addIssueToken,
        flagCounts,
        totalFlagCount,

        // Quick View: 1. Pending Tasks / Works
        pendingTasks,
        setPendingTasks,
        updatePendingTaskField,
        completePendingTask,
        addPendingTask,
        deletePendingTask,

        // Quick View: 2. Team Communications
        teamCommunications,
        setTeamCommunications,
        addTeamCommunication,
        addCommunicationReply,
        updateCommunicationStatus,
        getServiceNotifications,
        deleteTeamCommunication,

        // Services
        services,
        addServiceType,
        deleteServiceType,

        // Clients
        clients,
        selectedClientId,
        setSelectedClientId,
        selectedClient,
        addClient,
        updateClient,
        ensureClientForName,
        isClientDataLinked,

        // BAS
        basRecords,
        setBasRecords,
        selectedBas,
        setSelectedBas,
        addBasRecord,
        updateBasRecordField,
        deleteBasRecord,
        lodgeBasWithAto,
        recentBasResponsibles,
        addRecentBasResponsible,
        recentBasPriorities,
        addRecentBasPriority,
        recentBasStatuses,
        addRecentBasStatus,
        recentBasSep21,
        addRecentBasSep21,
        basReportYear,
        setBasReportYear,
        basReportMonth,
        setBasReportMonth,
        monthlyBasStore,
        yearlyCompanyTaxReturnStore,
        basCustomColumns,
        addBasCustomColumn,
        deleteBasCustomColumn,
        updateBasCustomCell,
        getBasRecordsForPeriod,
        updateBasPeriodField,
        updateCompanyTaxReturn,
        addBasRecordToPeriod,
        deleteBasRecordFromPeriod,
        archiveBasRecord,
        restoreBasRecord,
        rollOverBasMonth,
        currentBasPeriodKey,

        // Payslips & Wages
        payRuns,
        payslips,
        selectedPayslip,
        setSelectedPayslip,
        createPayRun,
        approvePayRun,

        // Payslip Tracking Table
        payslipTracking,
        setPayslipTracking,
        updatePayslipTrackingRow,
        updatePayslipTrackingField,
        addPayslipTrackingRow,
        deletePayslipTrackingRow,
        archivePayslipTrackingRow,
        restorePayslipTrackingRow,
        recentPayrunPeriods,
        addRecentPayrunPeriod,
        recentNotes,
        addRecentNote,

        // DASP Clients
        daspClients,
        addDaspClient,
        updateDaspClientField,
        deleteDaspClient,

        // Global UI
        activeModal,
        setActiveModal,
        authModalView,
        setAuthModalView,
        openAuthModal,
        isLoggedOutGate,
        setIsLoggedOutGate,
        period,
        setPeriod,
        globalSearch,
        setGlobalSearch,
        sidebarVisible,
        setSidebarVisible,
        toggleSidebar,
        toast,
        showToast,
        resetAllData
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used within AppProvider");
  return context;
}
