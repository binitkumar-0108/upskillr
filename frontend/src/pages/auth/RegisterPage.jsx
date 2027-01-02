import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { GraduationCap, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { ROLE_HOME } from '../../constants/roles';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [form, setForm] = useState({
    name: '',
    email: state?.email ?? '',
    password: '',
    role: state?.role === 'instructor' ? 'instructor' : 'learner',
  });
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleChange = e => setForm(p => ({ ...p, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password.length < 6) { toast.error('Password must be at least 6 characters'); return; }
    setLoading(true);
    const res = await register(form.name, form.email, form.password, form.role);
    setLoading(false);
    if (res.success) { toast.success(`Welcome, ${res.user.name}`); navigate(ROLE_HOME[res.user.role] || '/dashboard', { replace: true }); }
    else toast.error(res.message);
  };

  return (
      <>
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-action mb-4">
            <GraduationCap className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-xl font-bold text-ink">Create an account</h1>
          <p className="text-sm text-ink-secondary mt-1">
            {state?.email ? 'We couldn’t find an account for this email. Sign up below.' : 'Join UpSkillr today'}
          </p>
        </div>

        <div className="bg-pg-surface border border-ui-border rounded-lg shadow-surface p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="field-group">
              <label className="field-label">Full name</label>
              <input name="name" type="text" className="field" placeholder="Jane Smith"
                value={form.name} onChange={handleChange} required />
            </div>
            <div className="field-group">
              <label className="field-label">Email address</label>
              <input name="email" type="email" className="field" placeholder="you@example.com"
                value={form.email} onChange={handleChange} required />
            </div>
            <div className="field-group">
              <label className="field-label">Password</label>
              <div className="relative">
                <input name="password" type={showPw ? 'text' : 'password'} autoComplete="new-password" className="field pr-9"
                  placeholder="Minimum 6 characters" value={form.password} onChange={handleChange} required />
                <button type="button" onClick={() => setShowPw(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink">
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="field-group">
              <label className="field-label">I am a…</label>
              <select name="role" className="field" value={form.role} onChange={handleChange}>
                <option value="learner">Learner</option>
                <option value="instructor">Instructor</option>
              </select>
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full justify-center mt-2">
              {loading ? 'Creating account…' : 'Create Account'}
            </button>
          </form>
          <p className="text-xs text-ink-secondary text-center mt-4">
            Already have an account?{' '}
            <Link to="/login" replace state={{ fromHome: true }} className="text-accent font-medium hover:underline">Sign in</Link>
          </p>
        </div>
      </>
  );
}
