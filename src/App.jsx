import React, { useState } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useApp } from './context/AppContext';
import ErrorBoundary from './components/common/ErrorBoundary';
import Sidebar from './components/layout/Sidebar';

// Modals
import AddClientModal from './components/modals/AddClientModal';
import AddServiceModal from './components/modals/AddServiceModal';
import AuthModal from './components/modals/AuthModal';
import AddIssueTokenModal from './components/modals/AddIssueTokenModal';
import PrepareBasModal from './components/modals/PrepareBasModal';
import PayslipModal from './components/modals/PayslipModal';
import CreatePayRunModal from './components/modals/CreatePayRunModal';
import GlobalSearchModal from './components/modals/GlobalSearchModal';

// Pages
import TeamCommunicationPage from './pages/teamCommunicationPage';
import BasPage from './pages/BasPage';
import PayslipsPage from './pages/PayslipsPage';
import DaspClientPage from './pages/DaspClientPage';
import ClientsPage from './pages/ClientsPage';
import ClientProfilePage from './pages/ClientProfilePage';
import CustomServicePage from './pages/CustomServicePage';

export default function App() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const { toast, sidebarVisible, toggleSidebar, isLoggedOutGate, activeModal, setActiveModal, logout } = useApp();

  const handleConfirmLogout = () => {
    setMobileOpen(false);
    navigate('/');
    logout();
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-surface font-body-md text-on-surface antialiased flex flex-col overflow-x-hidden">
      {/* Sidebar Rail */}
      <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />

      {/* Main Layout Area */}
      <div className={`${sidebarVisible ? 'lg:pl-72' : 'lg:pl-0'} transition-all duration-300 flex flex-col min-h-screen w-full min-w-0`}>
        {/* Mobile Top Bar (prevents hamburger button from overlapping page titles) */}
        <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between h-12 px-3 bg-surface-container-lowest/95 backdrop-blur-sm border-b border-outline-variant/25">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-1.5 text-secondary hover:text-on-surface rounded-lg hover:bg-surface-container transition flex items-center justify-center"
            aria-label="Open Sidebar"
            title="Open Sidebar"
          >
            <span className="material-symbols-outlined text-[22px]">menu</span>
          </button>
          <span className="font-bold text-sm text-on-surface tracking-tight">LedgerPoint MIS</span>
          <div className="w-8" />
        </div>

        {/* Desktop Sidebar Reopen Button when collapsed */}
        <button
          type="button"
          onClick={toggleSidebar}
          className={`hidden ${!sidebarVisible ? 'lg:flex' : 'lg:hidden'} fixed top-3 left-3 z-30 p-1.5 bg-surface-container-lowest/90 backdrop-blur-sm border border-outline-variant/30 text-secondary hover:text-on-surface rounded-lg hover:bg-surface-container shadow-xs transition items-center justify-center`}
          aria-label="Show Sidebar"
          title="Show Sidebar"
        >
          <span className="material-symbols-outlined text-[20px]">menu</span>
        </button>

        {/* Content Body */}
        <main className={`relative pt-5 lg:pt-7 bg-surface min-h-screen w-full min-w-0 px-4 sm:px-6 lg:px-gutter-desktop transition-all duration-200 ${isLoggedOutGate ? 'blur-sm pointer-events-none select-none' : ''}`}>
          <Routes>
            <Route path="/" element={<TeamCommunicationPage />} />
            <Route path="/team-communications" element={<TeamCommunicationPage />} />
            <Route path="/quick-view" element={<TeamCommunicationPage />} />
            <Route path="/services/bas" element={<BasPage />} />
            <Route path="/services/payslips" element={<PayslipsPage />} />
            <Route path="/services/dasp" element={<DaspClientPage />} />
            <Route path="/services/:serviceId" element={<CustomServicePage />} />
            <Route path="/clients" element={<ClientsPage />} />
            <Route path="/clients/:clientId" element={<ClientProfilePage />} />
            <Route path="/client-profile" element={<ClientProfilePage />} />
            <Route path="*" element={<Navigate to="/team-communications" replace />} />
          </Routes>
        </main>
      </div>

      {/* Global Interactive Modals */}
      <AddClientModal />
      <AddServiceModal />
      <AuthModal />
      <AddIssueTokenModal />
      <PrepareBasModal />
      <PayslipModal />
      <CreatePayRunModal />
      <GlobalSearchModal />

      {/* Logout Confirmation Modal */}
      {activeModal === 'confirmLogout' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-on-surface/40 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-surface-container-lowest rounded-2xl shadow-2xl border border-outline-variant/30 p-6 flex flex-col gap-5">
            <h3 className="text-base font-bold text-on-surface">Do you want to logout?</h3>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="h-10 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-sm font-semibold text-on-surface transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="h-10 px-5 rounded-xl bg-error hover:bg-error/90 text-white text-sm font-bold transition"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification Pill */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl text-white shadow-2xl animate-bounce-short border ${
            toast.type === 'error'
              ? 'bg-error border-error-container'
              : 'bg-slate-900 border-outline-variant/30'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">
            {toast.type === 'error' ? 'error' : 'check_circle'}
          </span>
          <span className="font-label-md text-xs font-semibold">{toast.message}</span>
        </div>
      )}
      </div>
    </ErrorBoundary>
  );
}
