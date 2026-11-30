import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { getAuthToken } from '../../api/client';

export default function AuthModal() {
  const {
    activeModal,
    setActiveModal,
    authModalView,
    isLoggedOutGate,
    login,
    signup,
    ssoLogin,
    resetPassword,
    changePassword,
    currentUser,
    logout,
  } = useApp();

  const isSignedIn = Boolean(getAuthToken()) && currentUser?.id !== 'GUEST';
  const [view, setView] = useState('login'); // 'login' | 'signup' | 'reset' | 'account' | 'created'

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [createdUserName, setCreatedUserName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (activeModal === 'auth') {
      setErrorMsg('');
      setSuccessMsg('');
      setPassword('');
      setConfirmPassword('');
      setCurrentPassword('');
      if (isSignedIn) {
        setView('account');
      } else if (authModalView === 'reset' || authModalView === 'signup') {
        setView(authModalView);
      } else {
        setView('login');
      }
    }
  }, [activeModal, authModalView, isSignedIn]);

  if (activeModal !== 'auth') return null;

  const switchView = (nextView) => {
    setView(nextView);
    setErrorMsg('');
    setSuccessMsg('');
    setPassword('');
    setConfirmPassword('');
    setCurrentPassword('');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await login(email.trim(), password);
      if (res && !res.ok) setErrorMsg(res.error || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!name.trim()) {
      setErrorMsg('Name is required.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await signup({
        name: name.trim(),
        email: email.trim(),
        password,
        confirmPassword,
      });
      if (res && !res.ok) {
        setErrorMsg(res.error || 'Sign up failed.');
      } else {
        setCreatedUserName(res?.user?.name || name.trim());
        setName('');
        setPassword('');
        setConfirmPassword('');
        setView('created');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSso = async () => {
    setErrorMsg('');
    if (!email.trim()) {
      setErrorMsg('Enter your email for SSO.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await ssoLogin(email.trim());
      if (res && !res.ok) setErrorMsg(res.error || 'SSO login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await resetPassword({
        email: email.trim(),
        newPassword: password,
        confirmPassword,
      });
      if (res && !res.ok) {
        setErrorMsg(res.error || 'Reset failed.');
      } else {
        setSuccessMsg('Password updated.');
        setPassword('');
        setConfirmPassword('');
        setTimeout(() => switchView('login'), 800);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await changePassword({
        currentPassword,
        newPassword: password,
        confirmPassword,
      });
      if (res && !res.ok) {
        setErrorMsg(res.error || 'Password update failed.');
      } else {
        setSuccessMsg('Password changed.');
        setCurrentPassword('');
        setPassword('');
        setConfirmPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = () => {
    logout();
    switchView('login');
  };

  const titleMap = {
    login: 'Sign In',
    signup: 'Sign Up',
    reset: 'Reset Password',
    account: 'Account',
    created: 'Account Created',
  };

  const inputClass =
    'w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-outline-variant/40 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition';
  const labelClass = 'text-sm font-medium text-on-surface block mb-1.5';
  const primaryBtnClass =
    'h-11 w-full rounded-xl bg-primary hover:bg-primary/90 disabled:opacity-50 text-on-primary text-sm font-semibold transition';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-on-surface/40 backdrop-blur-xs">
      <div className="w-full max-w-md bg-surface-container-lowest rounded-2xl shadow-2xl border border-outline-variant/30 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container-low">
          <h2 className="font-bold text-base text-on-surface">{titleMap[view]}</h2>
          {!isLoggedOutGate && (
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="p-1.5 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container transition"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          )}
        </div>

        {/* Sign In / Sign Up Tabs */}
        {(view === 'login' || view === 'signup') && (
          <div className="flex border-b border-outline-variant/20 bg-surface-container-low">
            <button
              type="button"
              onClick={() => switchView('login')}
              className={`flex-1 py-3 text-sm font-semibold text-center border-b-2 transition ${
                view === 'login'
                  ? 'border-primary text-primary bg-surface-container-lowest'
                  : 'border-transparent text-secondary hover:text-on-surface'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchView('signup')}
              className={`flex-1 py-3 text-sm font-semibold text-center border-b-2 transition ${
                view === 'signup'
                  ? 'border-primary text-primary bg-surface-container-lowest'
                  : 'border-transparent text-secondary hover:text-on-surface'
              }`}
            >
              Sign Up
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-6 sm:p-7 flex flex-col gap-4">
          {errorMsg && (
            <div className="px-4 py-2.5 rounded-xl bg-error/10 border border-error/30 text-error text-sm font-medium">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 text-sm font-medium">
              {successMsg}
            </div>
          )}

          {view === 'login' && (
            <form onSubmit={handleLogin} className="flex flex-col gap-4">
              <div>
                <label className={labelClass}>Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@example.com"
                  className={inputClass}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-sm font-medium text-on-surface">Password</label>
                  <button
                    type="button"
                    onClick={() => switchView('reset')}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Reset password
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </div>

              <button type="submit" disabled={submitting} className={primaryBtnClass}>
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>

              <div className="flex items-center gap-3 my-0.5">
                <div className="h-px flex-1 bg-outline-variant/25" />
                <span className="text-xs uppercase tracking-wider text-secondary">or</span>
                <div className="h-px flex-1 bg-outline-variant/25" />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleSso}
                className="h-11 w-full rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant/40 text-sm font-semibold text-on-surface flex items-center justify-center gap-2 transition"
              >
                <span className="material-symbols-outlined text-[18px]">passkey</span>
                <span>SSO Login</span>
              </button>
            </form>
          )}

          {view === 'signup' && (
            <form onSubmit={handleSignup} className="flex flex-col gap-4">
              <div>
                <label className={labelClass}>Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@example.com"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </div>

              <button type="submit" disabled={submitting} className={primaryBtnClass}>
                {submitting ? 'Creating account...' : 'Sign Up'}
              </button>

              <div className="flex items-center gap-3 my-0.5">
                <div className="h-px flex-1 bg-outline-variant/25" />
                <span className="text-xs uppercase tracking-wider text-secondary">or</span>
                <div className="h-px flex-1 bg-outline-variant/25" />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleSso}
                className="h-11 w-full rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant/40 text-sm font-semibold text-on-surface flex items-center justify-center gap-2 transition"
              >
                <span className="material-symbols-outlined text-[18px]">passkey</span>
                <span>SSO Login</span>
              </button>
            </form>
          )}

          {view === 'created' && (
            <div className="py-4 flex flex-col items-center text-center gap-4">
              <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-700 flex items-center justify-center">
                <span className="material-symbols-outlined text-[26px]">check_circle</span>
              </div>
              <div className="space-y-1">
                <p className="text-base font-bold text-on-surface">User created successfully</p>
                {createdUserName && (
                  <p className="text-sm text-secondary">{createdUserName}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className={primaryBtnClass}
              >
                Continue
              </button>
            </div>
          )}

          {view === 'reset' && (
            <form onSubmit={handleResetPassword} className="flex flex-col gap-4">
              <div>
                <label className={labelClass}>Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@example.com"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>New Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </div>

              <button type="submit" disabled={submitting} className={primaryBtnClass}>
                {submitting ? 'Updating...' : 'Reset Password'}
              </button>

              <button
                type="button"
                onClick={() => switchView('login')}
                className="text-sm font-medium text-secondary hover:text-on-surface text-center transition"
              >
                Back to Sign In
              </button>
            </form>
          )}

          {view === 'account' && (
            <form onSubmit={handleChangePassword} className="flex flex-col gap-4">
              <div className="px-4 py-3 rounded-xl bg-surface-container-low border border-outline-variant/25 flex items-center justify-between">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-on-surface truncate">{currentUser?.name}</div>
                  <div className="text-xs text-secondary truncate">{currentUser?.email}</div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-sm font-semibold text-error hover:underline shrink-0 ml-3"
                >
                  Sign Out
                </button>
              </div>

              <div>
                <label className={labelClass}>Current Password</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>New Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </div>

              <button type="submit" disabled={submitting} className={primaryBtnClass}>
                {submitting ? 'Updating...' : 'Change Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
