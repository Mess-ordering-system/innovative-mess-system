import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';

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
