import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Lock, LogIn, UserPlus, X } from 'lucide-react';
import { Modal } from './Modal';

interface LoginGateProps {
  role: 'staff' | 'admin';
  onSignIn: (email: string, password: string, role: 'staff' | 'admin') => Promise<string>;
}

export function LoginGate({ role, onSignIn }: LoginGateProps) {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const destination = await onSignIn(email.trim(), password, role);
      navigate(destination, { replace: true });
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <section className="bg-[#1E964F] text-white">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-10 sm:py-12 text-center">
          <div className="text-xs font-medium text-[#D5F0DF]">Innovative Mess / Staff Sign In</div>
          <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight mt-2 text-balance">
            Staff Sign In
          </h1>
          <p className="text-sm text-[#D7ECE0] mt-2 max-w-xl mx-auto">
            Sign in with your university mess account.
          </p>
        </div>
      </section>

      <div className="max-w-md mx-auto px-4 py-12 sm:py-14">
        <div className="card-soft overflow-hidden">
          <div className="px-6 py-4 bg-[#EBF6EF] border-b border-[#D2E4D9] text-[#1E964F] flex items-center gap-2.5">
            <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold">Staff Login</h2>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                autoFocus
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@university.edu"
                className="w-full px-3.5 py-2.5 text-sm border border-[#D2E4D9] rounded-lg bg-[#FAFDFB] text-[#1B2720] placeholder:text-[#7F8F85] focus:outline-none focus:bg-white focus:border-[#1E964F] transition-colors"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter password"
                className="w-full px-3.5 py-2.5 text-sm border border-[#D2E4D9] rounded-lg bg-[#FAFDFB] text-[#1B2720] placeholder:text-[#7F8F85] focus:outline-none focus:bg-white focus:border-[#1E964F] transition-colors"
              />
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-[#B43E32] bg-[#FCF3F2] border border-[#F0D5D2] rounded-lg px-3.5 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-[#1E964F] hover:bg-[#146B38] disabled:opacity-60 rounded-lg shadow-[0_1px_2px_rgba(20,74,42,0.12)] transition-colors cursor-pointer"
            >
              {submitting ? 'Signing In…' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

interface LoginModalProps {
  open: boolean;
  hasEverSignedIn?: boolean;
  onSignIn: (email: string, password: string) => Promise<string>;
  onSignUp: (name: string, email: string, password: string) => Promise<boolean>;
  onClose: () => void;
}

export function LoginModal({
  open,
  hasEverSignedIn = false,
  onSignIn,
  onSignUp,
  onClose,
}: LoginModalProps) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const title = hasEverSignedIn ? 'Log In' : 'Sign In';

  const switchMode = (nextMode: 'signin' | 'signup') => {
    setMode(nextMode);
    setError(null);
    setMessage(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        if (!name.trim()) {
          setError('Please enter your full name.');
          return;
        }
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          return;
        }
        const hasSession = await onSignUp(name.trim(), email.trim().toLowerCase(), password);
        if (hasSession) {
          onClose();
        } else {
          setMessage('Check your email to confirm your account, then sign in.');
          setPassword('');
          setConfirmPassword('');
        }
      } else {
        const destination = await onSignIn(email.trim(), password);
        onClose();
        navigate(destination, { replace: true });
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Unable to complete this request.');
    } finally {
      setSubmitting(false);
    }
  };

  const heading = mode === 'signup' ? 'Sign Up' : title;

  return (
    <Modal
      open={open}
      onClose={onClose}
      ariaLabel={heading}
      maxWidthClass="max-w-[400px]"
    >
      <div className="bg-white rounded-xl shadow-[0_20px_50px_-15px_rgba(20,74,42,0.22)] overflow-hidden w-full border border-[#DCE8E0]">
        <div className="px-6 pt-6 pb-4 flex items-center justify-between border-b border-[#EBF6EF]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#188043] flex items-center justify-center shrink-0">
              {mode === 'signup'
                ? <UserPlus className="w-5 h-5 text-white" aria-hidden="true" />
                : <LogIn className="w-5 h-5 text-white" aria-hidden="true" />}
            </div>
            <h1 className="font-display text-lg font-semibold text-[#1B2720] leading-tight">
              {heading}
            </h1>
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#64756B] hover:text-[#1B2720] hover:bg-[#F3F7F4] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="text-xs font-medium text-[#B43E32] bg-[#FCF3F2] border border-[#F0D5D2] rounded-lg px-3.5 py-2.5 leading-relaxed"
            >
              {error}
            </div>
          )}
          {message && (
            <div
              role="status"
              className="text-xs font-medium text-[#176B3A] bg-[#EBF6EF] border border-[#D2E4D9] rounded-lg px-3.5 py-2.5 leading-relaxed"
            >
              {message}
            </div>
          )}

          {mode === 'signup' && (
            <div>
              <label htmlFor="modal-auth-name" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
                Full Name
              </label>
              <input
                id="modal-auth-name"
                type="text"
                required
                autoFocus
                maxLength={60}
                autoComplete="name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setError(null);
                  setMessage(null);
                }}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:bg-white focus:border-[#1E964F] focus:ring-2 focus:ring-[#1E964F]/15"
              />
            </div>
          )}

          <div>
            <label htmlFor="modal-auth-email" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
              Email Address
            </label>
            <input
              id="modal-auth-email"
              type="email"
              required
              autoFocus
              autoComplete="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError(null);
                setMessage(null);
              }}
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:bg-white focus:border-[#1E964F] focus:ring-2 focus:ring-[#1E964F]/15"
            />
          </div>

          <div>
            <label htmlFor="modal-auth-password" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="modal-auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError(null);
                  setMessage(null);
                }}
                className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg text-[#1B2720] focus:outline-none focus:bg-white focus:border-[#1E964F] focus:ring-2 focus:ring-[#1E964F]/15"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((visible) => !visible)}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-[#64756B] hover:text-[#1B2720] cursor-pointer"
              >
                {showPassword
                  ? <EyeOff className="w-4 h-4" aria-hidden="true" />
                  : <Eye className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
          </div>

          {mode === 'signup' && (
            <div>
              <label htmlFor="modal-auth-confirm-password" className="block text-xs font-medium text-[#4A5B51] mb-1.5">
                Confirm Password
              </label>
              <input
                id="modal-auth-confirm-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setError(null);
                  setMessage(null);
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
                ? mode === 'signup' ? 'Signing up...' : 'Signing in...'
                : heading}
            </span>
          </button>

          <div className="pt-1 flex justify-center text-xs">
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
                Back to {title}
              </button>
            )}
          </div>
        </form>
      </div>
    </Modal>
  );
}
