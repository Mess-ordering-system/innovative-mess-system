import { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { AuthSession } from '../types';
import { Modal } from './Modal';

type AuthMode = 'signin' | 'signup' | 'forgot' | 'setup-admin';

interface AuthPanelContentProps {
  currentSession: AuthSession | null;
  hasEverSignedIn: boolean;
  accessDeniedMessage?: string | null;
  authError: string | null;
  primaryAdminEmail?: string | null;
  adminNeedsSetup: boolean;
  onSignIn: (payload: { email: string; password: string }) => Promise<string | null>;
  onSignUp: (payload: {
    name: string;
    email: string;
    password: string;
  }) => Promise<string | null>;
  onClaimPrimaryAdmin: (password: string) => Promise<string | null>;
  onGoToPublicMenu: () => void;
  onSignOut: () => void;
  onClose?: () => void;
}

function AuthCardContent({
  currentSession,
  hasEverSignedIn,
  accessDeniedMessage,
  authError,
  primaryAdminEmail,
  adminNeedsSetup,
  onSignIn,
  onSignUp,
  onClaimPrimaryAdmin,
  onGoToPublicMenu,
  onSignOut,
  onClose,
}: AuthPanelContentProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const authLabel = hasEverSignedIn ? 'Log In' : 'Sign In';
  const authProgressLabel = hasEverSignedIn ? 'Logging in...' : 'Signing in...';
  const shownError = accessDeniedMessage || localError || authError;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setResetSent(false);
    setPassword('');
    setConfirmPassword('');
    if (next === 'setup-admin' && primaryAdminEmail) {
      setEmail(primaryAdminEmail);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanEmail = email.trim().toLowerCase();

    if (mode !== 'setup-admin') {
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setLocalError('Please enter a valid email address.');
        return;
      }
    }

    if (mode === 'forgot') {
      setSubmitting(true);
      setLocalError(null);
      window.setTimeout(() => {
        setSubmitting(false);
        setResetSent(true);
      }, 300);
      return;
    }

    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup') {
      if (!name.trim()) {
        setLocalError('Please enter your full name.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      setLocalError(null);
      const err = await onSignUp({
        name: name.trim(),
        email: cleanEmail,
        password,
      });
      setSubmitting(false);
      if (err) setLocalError(err);
      return;
    }

    if (mode === 'setup-admin') {
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      setLocalError(null);
      const err = await onClaimPrimaryAdmin(password);
      setSubmitting(false);
      if (err) setLocalError(err);
      return;
    }

    setSubmitting(true);
    setLocalError(null);
    const err = await onSignIn({ email: cleanEmail, password });
    setSubmitting(false);
    if (err) setLocalError(err);
  };

  const HeaderIcon =
    mode === 'signup' ? UserPlus : mode === 'setup-admin' ? ShieldCheck : LogIn;

  const heading =
    mode === 'forgot'
      ? 'Reset Password'
      : mode === 'signup'
        ? 'Sign Up'
        : mode === 'setup-admin'
          ? 'Set Admin Password'
          : authLabel;

  return (
    <div className="bg-white rounded-xl shadow-[0_20px_50px_-15px_rgba(20,74,42,0.22)] overflow-hidden w-full border border-[#DCE8E0]">
      <div className="px-6 pt-6 pb-4 flex items-center justify-between border-b border-[#EBF6EF]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#188043] flex items-center justify-center shrink-0">
            <HeaderIcon className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <h1 className="font-display text-lg font-semibold text-[#1B2720] leading-tight">
            {heading}
          </h1>
        </div>
        {onClose && (
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#64756B] hover:text-[#1B2720] hover:bg-[#F3F7F4] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="p-6 space-y-4">
        {shownError && (
          <div
            role="alert"
            className="text-xs font-medium text-[#B43E32] bg-[#FCF3F2] border border-[#F0D5D2] rounded-lg px-3.5 py-2.5 leading-relaxed"
          >
            {shownError}
          </div>
        )}

        {currentSession && accessDeniedMessage ? (
          <div className="space-y-3">
            <p className="text-xs text-[#4A5B51] bg-[#F6F9F7] border border-[#DCE8E0] rounded-lg px-3.5 py-2.5">
              Signed in as <span className="font-semibold text-[#1B2720]">{currentSession.email}</span> (
              <span className="font-semibold capitalize">{currentSession.role}</span>).
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onGoToPublicMenu}
                className="flex-1 min-h-[42px] px-4 py-2 text-sm font-medium text-[#1B2720] bg-[#EBF6EF] hover:bg-[#D7ECE0] rounded-lg cursor-pointer"
              >
                Menu
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="flex-1 min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg cursor-pointer"
              >
                Switch Account
              </button>
            </div>
          </div>
        ) : mode === 'forgot' && resetSent ? (
          <div className="space-y-4 text-center py-2">
            <div className="w-11 h-11 rounded-full bg-[#EBF6EF] text-[#188043] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-xs text-[#4A5B51] leading-relaxed">
              Contact an administrator to reset the password for{' '}
              <span className="font-medium text-[#1B2720]">{email.trim().toLowerCase()}</span>.
            </p>
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className="w-full min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg cursor-pointer"
            >
              Back to {authLabel}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  autoFocus
                  maxLength={60}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setLocalError(null);
                  }}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:bg-white focus:border-[#1E964F] focus:ring-2 focus:ring-[#1E964F]/15"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                readOnly={mode === 'setup-admin'}
                autoFocus={mode === 'signin' || mode === 'forgot'}
                autoComplete="email"
                value={mode === 'setup-admin' ? primaryAdminEmail ?? '' : email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setLocalError(null);
                }}
                className={`w-full px-3.5 py-2.5 text-sm border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:border-[#1E964F] focus:ring-2 focus:ring-[#1E964F]/15 ${
                  mode === 'setup-admin' ? 'bg-[#F1F6F3] text-[#4A5B51]' : 'bg-[#FAFDFB] focus:bg-white'
                }`}
              />
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="auth-password" className="block text-xs font-medium text-[#4A5B51]">
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-[#188043] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoFocus={mode === 'setup-admin'}
                    autoComplete={
                      mode === 'signup' || mode === 'setup-admin' ? 'new-password' : 'current-password'
                    }
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setLocalError(null);
                    }}
                    className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:bg-white focus:border-[#1E964F] focus:ring-2 focus:ring-[#1E964F]/15"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-[#64756B] hover:text-[#1B2720] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {(mode === 'signup' || mode === 'setup-admin') && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-medium text-[#4A5B51] mb-1.5"
                >
                  Confirm Password
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setLocalError(null);
                  }}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:bg-white focus:border-[#1E964F] focus:ring-2 focus:ring-[#1E964F]/15"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>
                {submitting
                  ? mode === 'forgot'
                    ? 'Submitting...'
                    : mode === 'signup'
                      ? 'Signing up...'
                      : mode === 'setup-admin'
                        ? 'Saving...'
                        : authProgressLabel
                  : mode === 'forgot'
                    ? 'Continue'
                    : mode === 'signup'
                      ? 'Sign Up'
                      : mode === 'setup-admin'
                        ? 'Save Password'
                        : authLabel}
              </span>
            </button>

            <div className="pt-1 flex flex-col items-center gap-2 text-xs">
              {mode === 'signin' ? (
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="font-medium text-[#188043] hover:underline cursor-pointer"
                >
                  Sign Up
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="font-medium text-[#4A5B51] hover:text-[#1B2720] cursor-pointer"
                >
                  Back to {authLabel}
                </button>
              )}

              {mode === 'signin' && adminNeedsSetup && primaryAdminEmail && (
                <button
                  type="button"
                  onClick={() => switchMode('setup-admin')}
                  className="text-[#64756B] hover:text-[#188043] cursor-pointer"
                >
                  Set initial admin password
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

interface LoginGateProps {
  currentSession: AuthSession | null;
  hasEverSignedIn: boolean;
  accessDeniedMessage?: string | null;
  authError: string | null;
  primaryAdminEmail?: string | null;
  adminNeedsSetup: boolean;
  onSignIn: (payload: { email: string; password: string }) => Promise<string | null>;
  onSignUp: (payload: {
    name: string;
    email: string;
    password: string;
  }) => Promise<string | null>;
  onClaimPrimaryAdmin: (password: string) => Promise<string | null>;
  onCancel: () => void;
  onSignOut: () => void;
}

export function LoginGate({
  currentSession,
  hasEverSignedIn,
  accessDeniedMessage,
  authError,
  primaryAdminEmail,
  adminNeedsSetup,
  onSignIn,
  onSignUp,
  onClaimPrimaryAdmin,
  onCancel,
  onSignOut,
}: LoginGateProps) {
  return (
    <section className="max-w-[400px] mx-auto my-14 px-4 flex justify-center">
      <AuthCardContent
        currentSession={currentSession}
        hasEverSignedIn={hasEverSignedIn}
        accessDeniedMessage={accessDeniedMessage}
        authError={authError}
        primaryAdminEmail={primaryAdminEmail}
        adminNeedsSetup={adminNeedsSetup}
        onSignIn={onSignIn}
        onSignUp={onSignUp}
        onClaimPrimaryAdmin={onClaimPrimaryAdmin}
        onGoToPublicMenu={onCancel}
        onSignOut={onSignOut}
      />
    </section>
  );
}

interface LoginModalProps {
  open: boolean;
  currentSession: AuthSession | null;
  hasEverSignedIn: boolean;
  authError: string | null;
  primaryAdminEmail?: string | null;
  adminNeedsSetup: boolean;
  onSignIn: (payload: { email: string; password: string }) => Promise<string | null>;
  onSignUp: (payload: {
    name: string;
    email: string;
    password: string;
  }) => Promise<string | null>;
  onClaimPrimaryAdmin: (password: string) => Promise<string | null>;
  onClose: () => void;
  onSignOut: () => void;
}

export function LoginModal({
  open,
  currentSession,
  hasEverSignedIn,
  authError,
  primaryAdminEmail,
  adminNeedsSetup,
  onSignIn,
  onSignUp,
  onClaimPrimaryAdmin,
  onClose,
  onSignOut,
}: LoginModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      ariaLabel={hasEverSignedIn ? 'Log In' : 'Sign In'}
      maxWidthClass="max-w-[400px]"
    >
      <AuthCardContent
        currentSession={currentSession}
        hasEverSignedIn={hasEverSignedIn}
        authError={authError}
        primaryAdminEmail={primaryAdminEmail}
        adminNeedsSetup={adminNeedsSetup}
        onSignIn={onSignIn}
        onSignUp={onSignUp}
        onClaimPrimaryAdmin={onClaimPrimaryAdmin}
        onGoToPublicMenu={onClose}
        onSignOut={onSignOut}
        onClose={onClose}
      />
    </Modal>
  );
}
