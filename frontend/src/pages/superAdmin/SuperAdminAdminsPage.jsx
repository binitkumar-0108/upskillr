import { useCallback, useEffect, useMemo, useState } from 'react';
import { Mail, Plus, Search, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import Modal from '../../components/common/Modal';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import api from '../../api/axiosInstance';

const EMPTY_FORM = { name: '', email: '', password: '' };

export default function SuperAdminAdminsPage() {
  const [admins, setAdmins] = useState([]);
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadAdmins = useCallback(async () => {
    setLoading(true); setError('');
    try { const { data } = await api.get('/admins'); setAdmins(data); }
    catch (err) { setError(err.response?.data?.message || 'Could not load administrators'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { loadAdmins(); }, [loadAdmins]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query ? admins.filter((admin) => `${admin.name} ${admin.email}`.toLowerCase().includes(query)) : admins;
  }, [admins, search]);

  const handleCreate = async (event) => {
    event.preventDefault(); setSaving(true);
    try {
      const { data } = await api.post('/admins', form);
      setAdmins((current) => [data, ...current]); setForm(EMPTY_FORM); setAddOpen(false); toast.success('Admin account created');
    } catch (err) { toast.error(err.response?.data?.message || 'Could not create admin'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (admin) => {
    if (!window.confirm(`Remove the admin account for ${admin.name}?`)) return;
    try { await api.delete(`/admins/${admin._id}`); setAdmins((current) => current.filter((item) => item._id !== admin._id)); toast.success('Admin removed'); }
    catch (err) { toast.error(err.response?.data?.message || 'Could not remove admin'); }
  };

  return <div className="page-chrome animate-fade-in">
    <div className="page-header"><div><p className="breadcrumb">Super Admin</p><h1 className="page-title">Administrators</h1><p className="text-sm text-ink-secondary mt-0.5">Create and remove platform admin accounts</p></div><button onClick={() => setAddOpen(true)} className="btn-primary"><Plus className="w-4 h-4" /> Add Admin</button></div>
    <div className="relative mb-4 max-w-sm"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted" /><input className="field pl-9" placeholder="Search admins…" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
    {loading ? <div className="flex justify-center py-16"><LoadingSpinner size="lg" /></div> : error ? <div className="bg-pg-surface border border-ui-border rounded-lg py-12 text-center"><p className="text-sm text-st-danger mb-4">{error}</p><button onClick={loadAdmins} className="btn-secondary">Try again</button></div> : <div className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden"><div className="overflow-x-auto"><table className="data-table"><thead><tr><th>Administrator</th><th className="hidden sm:table-cell">Added</th><th className="text-right">Actions</th></tr></thead><tbody>{filtered.length === 0 ? <tr><td colSpan={3} className="text-center py-12 text-ink-muted text-sm">{admins.length ? 'No admins match your search.' : 'No admins have been created yet.'}</td></tr> : filtered.map((admin) => <tr key={admin._id}><td><div className="flex items-center gap-2.5"><div className="w-7 h-7 rounded-full bg-st-warning-b flex items-center justify-center text-st-warning text-xs font-bold flex-shrink-0">{admin.name[0]?.toUpperCase()}</div><div><p className="font-medium text-ink text-sm">{admin.name}</p><p className="text-2xs text-ink-muted flex items-center gap-1"><Mail className="w-3 h-3" />{admin.email}</p></div></div></td><td className="hidden sm:table-cell text-ink-muted text-xs">{new Date(admin.createdAt).toLocaleDateString()}</td><td className="text-right"><button onClick={() => handleDelete(admin)} className="btn-icon text-st-danger hover:bg-st-danger-b" title={`Remove ${admin.name}`}><Trash2 className="w-4 h-4" /></button></td></tr>)}</tbody></table></div></div>}
    <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Create Admin Account"><form onSubmit={handleCreate} className="space-y-4"><div className="field-group"><label className="field-label">Full name</label><input className="field" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required /></div><div className="field-group"><label className="field-label">Email address</label><input type="email" className="field" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} required /></div><div className="field-group"><label className="field-label">Initial password</label><input type="password" minLength={8} className="field" value={form.password} onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} required /><p className="text-2xs text-ink-muted mt-1">At least 8 characters. Share it securely with the new admin.</p></div><div className="flex gap-3 pt-2"><button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Creating…' : 'Create Admin'}</button><button type="button" onClick={() => setAddOpen(false)} className="btn-secondary">Cancel</button></div></form></Modal>
  </div>;
}
