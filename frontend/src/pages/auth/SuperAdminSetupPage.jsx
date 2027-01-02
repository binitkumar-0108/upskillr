import ThemeToggle from '../../components/common/ThemeToggle';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap, KeyRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { ROLE_HOME } from '../../constants/roles';

export default function SuperAdminSetupPage() {
  const { setupSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', setupKey: '' });
  const [loading, setLoading] = useState(false);
  const onChange = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  const onSubmit = async (event) => {
    event.preventDefault(); setLoading(true);
    const result = await setupSuperAdmin(form.name, form.email, form.password, form.setupKey);
    setLoading(false);
    if (result.success) { toast.success('Super Admin account created'); navigate(ROLE_HOME[result.user.role] || '/dashboard', { replace: true }); }
    else toast.error(result.message);
  };
  return <div className="relative min-h-screen bg-pg-canvas flex items-center justify-center px-4 py-20">
    <div className="absolute right-4 top-4 sm:right-6 sm:top-6"><ThemeToggle /></div>
    <div className="w-full max-w-md">
    <div className="text-center mb-8"><div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-action mb-4"><GraduationCap className="w-5 h-5 text-white" /></div><h1 className="text-xl font-bold text-ink">Initial Super Admin setup</h1><p className="text-sm text-ink-secondary mt-1">Create the first platform administrator</p></div>
    <form onSubmit={onSubmit} className="bg-pg-surface border border-ui-border rounded-lg shadow-surface p-6 space-y-4">
      <div className="field-group"><label className="field-label">Full name</label><input name="name" className="field" value={form.name} onChange={onChange} required /></div>
      <div className="field-group"><label className="field-label">Email address</label><input name="email" type="email" className="field" value={form.email} onChange={onChange} required /></div>
      <div className="field-group"><label className="field-label">Password</label><input name="password" type="password" minLength={8} className="field" value={form.password} onChange={onChange} required /><p className="text-2xs text-ink-muted mt-1">Use at least 8 characters.</p></div>
      <div className="field-group"><label className="field-label">Server setup key</label><div className="relative"><KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted" /><input name="setupKey" type="password" autoComplete="off" className="field pl-9" value={form.setupKey} onChange={onChange} required /></div></div>
      <button type="submit" disabled={loading} className="btn-primary w-full justify-center">{loading ? 'Creating account…' : 'Create Super Admin'}</button>
      <p className="text-xs text-ink-secondary text-center">This one-time setup requires the key configured by the server operator. <Link to="/login" className="text-accent hover:underline">Back to sign in</Link></p>
    </form>
  </div></div>;
}
