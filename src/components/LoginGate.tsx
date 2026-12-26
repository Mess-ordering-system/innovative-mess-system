import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AppUserRole, AuthSession } from '../types';
import { Modal } from './Modal';

type AuthMode = 'signin' | 'signup' | 'forgot';

interface AuthPanelContentProps {
  initialRole: AppUserRole;
  lockRoleTab?: boolean;
  currentSession: AuthSession | null;
  accessDeniedMessage?: string | null;
  authError: string | null;
  onSignIn: (payload: { name: string; email: string; role: AppUserRole }) => void;
  onGoToStudentMenu: () => void;
  onSignOut: () => void;
  onClose?: () => void;
}

const ROLE_META: Record<
  AppUserRole,
  {
    label: string;
    title: string;
    signupTitle: string;
    subtitle: string;
    emailPlaceholder: string;
    icon: typeof ShieldCheck;
  }
> = {
  student: {
    label: 'Student',
    title: 'Student Sign In',
    signupTitle: 'Create Student Account',
    subtitle: 'Access your orders, receipts, and live pickup status.',
    emailPlaceholder: 'student@mess.ac.ke',
    icon: GraduationCap,
  },
  staff: {
    label: 'Staff',
    title: 'Kitchen Staff Sign In',
    signupTitle: 'Request Staff Account',
    subtitle: 'Receive tickets, prepare meals, and mark orders ready.',
    emailPlaceholder: 'staff@mess.ac.ke',
    icon: ChefHat,
  },
  admin: {
    label: 'Admin',
    title: 'Admin Console Sign In',
    signupTitle: 'Create Admin Account',
    subtitle: 'Manage menus, staff, payments, inventory, and reports.',
    emailPlaceholder: 'admin@mess.ac.ke',
    icon: ShieldCheck,
  },
};

function AuthCardContent({
  initialRole,
  lockRoleTab = false,
  currentSession,
  accessDeniedMessage,
  authError,
  onSignIn,
  onGoToStudentMenu,
  onSignOut,
  onClose,
}: AuthPanelContentProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [selectedRole, setSelectedRole] = useState<AppUserRole>(initialRole);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    setSelectedRole(initialRole);
  }, [initialRole]);

  const meta = ROLE_META[selectedRole];
  const Icon = meta.icon;
  const shownError = accessDeniedMessage || authError || localError;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setResetSent(false);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    if (mode === 'forgot') {
      setSubmitting(true);
      setLocalError(null);
      window.setTimeout(() => {
        setSubmitting(false);
        setResetSent(true);
      }, 450);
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
    }

    const cleanName = name.trim() || cleanEmail.split('@')[0] || meta.label;
    setSubmitting(true);
    setLocalError(null);

    // Frontend UI preview transition — swap with Supabase Auth call when connected
    window.setTimeout(() => {
      setSubmitting(false);
      onSignIn({ name: cleanName, email: cleanEmail, role: selectedRole });
    }, 350);
  };

  const heading =
    mode === 'forgot'
      ? 'Reset Password'
      : mode === 'signup'
        ? meta.signupTitle
        : meta.title;

  const subtitle =
    mode === 'forgot'
      ? 'Enter your account email and we will prepare a reset link.'
      : meta.subtitle;

  return (
    <div className="bg-white rounded-xl shadow-[0_20px_50px_-15px_rgba(20,74,42,0.28)] overflow-hidden w-full border border-[#DCE8E0]">
      <div className="bg-[#13261C] px-6 py-6 text-white relative">
        {onClose && (
          <button
            type="button"
            aria-label="Close login dialog"
            onClick={onClose}
            className="absolute right-4 top-4 w-9 h-9 rounded-lg flex items-center justify-center text-[#9DC5AD] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
        <div className="w-11 h-11 rounded-xl bg-[#1E964F] flex items-center justify-center mb-3">
          <Icon className="w-5 h-5 text-white" aria-hidden="true" />
        </div>
        <h1 className="font-display text-xl font-semibold leading-tight">{heading}</h1>
        <p className="text-xs text-[#B7D5C3] mt-1.5 leading-relaxed">{subtitle}</p>
      </div>

      <div className="p-6 space-y-4">
        {!lockRoleTab && mode !== 'forgot' && (
          <div>
            <p className="text-xs font-medium text-[#4A5B51] mb-2">Select portal</p>
            <div className="grid grid-cols-3 gap-2">
              {(['student', 'staff', 'admin'] as AppUserRole[]).map((role) => {
                const active = selectedRole === role;
                const TabIcon = ROLE_META[role].icon;
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => {
                      setSelectedRole(role);
                      setLocalError(null);
                    }}
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#EBF6EF] border-[#1E964F] text-[#146B38]'
                        : 'bg-[#FAFDFB] border-[#DCE8E0] text-[#4A5B51] hover:bg-[#F1F7F3]'
                    }`}
                  >
                    <TabIcon className="w-4 h-4" aria-hidden="true" />
                    <span>{ROLE_META[role].label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {shownError && (
          <div
            role="alert"
            className="text-xs font-medium text-[#B43E32] bg-[#FCF3F2] border border-[#F0D5D2] rounded-lg px-3.5 py-3 leading-relaxed"
          >
            {shownError}
          </div>
        )}

        {currentSession && accessDeniedMessage ? (
          <div className="space-y-2.5">
            <p className="text-xs text-[#4A5B51] bg-[#F6F9F7] border border-[#DCE8E0] rounded-lg px-3.5 py-2.5">
              Signed in as <span className="font-semibold text-[#1B2720]">{currentSession.email}</span> (role:{' '}
              <span className="font-semibold capitalize">{currentSession.role}</span>).
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onGoToStudentMenu}
                className="flex-1 min-h-[42px] px-4 py-2 text-sm font-medium text-[#1B2720] bg-[#EBF6EF] hover:bg-[#D7ECE0] rounded-lg cursor-pointer"
              >
                Public Menu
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
            <div className="w-12 h-12 rounded-full bg-[#EBF6EF] text-[#188043] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#1B2720]">Reset request previewed</p>
              <p className="text-xs text-[#64756B] leading-relaxed">
                Once Supabase Auth is connected, a password reset link will be sent to{' '}
                <span className="font-medium text-[#1B2720]">{email.trim().toLowerCase()}</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className="w-full min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg cursor-pointer"
            >
              Back to Sign In
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  maxLength={50}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setLocalError(null);
                  }}
                  placeholder="e.g. Faith Jepkurui"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:bg-white focus:border-[#1E964F]"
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
                autoFocus
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setLocalError(null);
                }}
                placeholder={meta.emailPlaceholder}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:bg-white focus:border-[#1E964F]"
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
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setLocalError(null);
                    }}
                    placeholder="At least 6 characters"
                    className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:bg-white focus:border-[#1E964F]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-[#64756B] hover:text-[#1B2720] cursor-pointer"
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

            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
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
                  placeholder="Re-enter password"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:bg-white focus:border-[#1E964F]"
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
                    ? 'Sending...'
                    : mode === 'signup'
                      ? 'Creating account...'
                      : 'Signing in...'
                  : mode === 'forgot'
                    ? 'Send Reset Link'
                    : mode === 'signup'
                      ? `Create ${meta.label} Account`
                      : `Sign in to ${meta.label} Portal`}
              </span>
            </button>

            <p className="text-[11px] text-[#64756B] text-center leading-relaxed">
              UI preview — ready to connect to Supabase Authentication on the backend.
            </p>

            <div className="pt-2 border-t border-[#EBF6EF] flex flex-wrap items-center justify-between gap-2 text-xs">
              {mode === 'signin' ? (
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="font-medium text-[#188043] hover:underline cursor-pointer"
                >
                  Create an account
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="font-medium text-[#188043] hover:underline cursor-pointer"
                >
                  Back to sign in
                </button>
              )}

              <button
                type="button"
                onClick={onGoToStudentMenu}
                className="font-medium text-[#64756B] hover:text-[#1B2720] cursor-pointer"
              >
                Public menu
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

interface LoginGateProps {
  role: AppUserRole;
  currentSession: AuthSession | null;
  accessDeniedMessage?: string | null;
  authError: string | null;
  onSignIn: (payload: { name: string; email: string; role: AppUserRole }) => void;
  onCancel: () => void;
  onSignOut: () => void;
}

export function LoginGate({
  role,
  currentSession,
  accessDeniedMessage,
  authError,
  onSignIn,
  onCancel,
  onSignOut,
}: LoginGateProps) {
  return (
    <section className="max-w-md mx-auto my-12 px-4 flex justify-center">
      <AuthCardContent
        initialRole={role}
        lockRoleTab
        currentSession={currentSession}
        accessDeniedMessage={accessDeniedMessage}
        authError={authError}
        onSignIn={onSignIn}
        onGoToStudentMenu={onCancel}
        onSignOut={onSignOut}
      />
    </section>
  );
}

interface LoginModalProps {
  open: boolean;
  currentSession: AuthSession | null;
  authError: string | null;
  onSignIn: (payload: { name: string; email: string; role: AppUserRole }) => void;
  onClose: () => void;
  onSignOut: () => void;
}

export function LoginModal({
  open,
  currentSession,
  authError,
  onSignIn,
  onClose,
  onSignOut,
}: LoginModalProps) {
  return (
    <Modal open={open} onClose={onClose} ariaLabel="Portal Sign In" maxWidthClass="max-w-md">
      <AuthCardContent
        initialRole="student"
        currentSession={currentSession}
        authError={authError}
        onSignIn={onSignIn}
        onGoToStudentMenu={onClose}
        onSignOut={onSignOut}
        onClose={onClose}
      />
    </Modal>
  );
}
