import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { GraduationCap, Mail, Lock, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { ROLE_HOME } from '../../constants/roles';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const res = await login(email, password);
    setLoading(false);
    if (res.success) {
      toast.success(`Welcome, ${res.user.name}`);
      navigate(from === '/dashboard' ? (ROLE_HOME[res.user.role] || '/dashboard') : from, { replace: true });
    }
    else toast.error(res.message);
  };

  return (
    <div className="min-h-screen bg-pg-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-sm">

        {/* Brand */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-accent mb-4">
            <GraduationCap className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-xl font-bold text-ink">Sign in to UpSkillr</h1>
          <p className="text-sm text-ink-secondary mt-1">Institutional learning management</p>
        </div>

        {/* Card */}
        <div className="bg-pg-surface border border-ui-border rounded-lg shadow-surface">

          {/* Manual form */}
          <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
            <div className="field-group">
              <label className="field-label">Email address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted" />
                <input type="email" className="field pl-9" placeholder="you@example.com"
                  value={email} onChange={e => setEmail(e.target.value)} required />
              </div>
            </div>
            <div className="field-group">
              <label className="field-label">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted" />
                <input type={showPw ? 'text' : 'password'} className="field pl-9 pr-9"
                  placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required />
                <button type="button" onClick={() => setShowPw(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink">
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full justify-center">
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <div className="px-6 pb-5 text-center">
            <p className="text-xs text-ink-secondary">
              Don't have an account?{' '}
              <Link to="/register" className="text-accent font-medium hover:underline">Create one</Link>
            </p>
            <p className="text-xs text-ink-muted mt-2"><Link to="/setup/super-admin" className="hover:text-accent hover:underline">Initial Super Admin setup</Link></p>
          </div>
        </div>
      </div>
    </div>
  );
}
