import { useCallback, useEffect, useMemo, useState } from 'react';
import { MoreHorizontal, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api/axiosInstance';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { useAuth } from '../../context/AuthContext';

export default function UserManagementPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [openMenu, setOpenMenu] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true); setError('');
    try { const { data } = await api.get('/users'); setUsers(data); }
    catch (err) { setError(err.response?.data?.message || 'Could not load users'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { loadUsers(); }, [loadUsers]);

  const filtered = useMemo(() => users.filter((person) => {
    const query = search.trim().toLowerCase();
    const matchesQuery = !query || `${person.name} ${person.email}`.toLowerCase().includes(query);
    const matchesRole = roleFilter === 'all' || person.role === roleFilter;
    const isActive = person.isActive !== false;
    const matchesStatus = statusFilter === 'all' || (statusFilter === 'active' ? isActive : !isActive);
    return matchesQuery && matchesRole && matchesStatus;
  }), [users, search, roleFilter, statusFilter]);

  const updateUser = async (person, changes, successMessage) => {
    try {
      const { data } = await api.patch(`/users/${person._id}`, changes);
      setUsers((current) => current.map((item) => item._id === data._id ? data : item));
      setOpenMenu(null); toast.success(successMessage);
    } catch (err) { toast.error(err.response?.data?.message || 'Could not update user'); }
  };

  return <div className="page-chrome animate-fade-in">
    <div className="page-header"><div><p className="breadcrumb">Admin</p><h1 className="page-title">Users</h1><p className="text-sm text-ink-secondary mt-0.5">{users.length} total · {users.filter((person) => person.isActive !== false).length} active</p></div></div>
    <div className="flex flex-col sm:flex-row gap-2 mb-4"><div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted" /><input className="field pl-9" placeholder="Search users…" value={search} onChange={(event) => setSearch(event.target.value)} /></div><select className="field w-auto" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}><option value="all">All roles</option><option value="learner">Learner</option><option value="instructor">Instructor</option><option value="admin">Admin</option></select><select className="field w-auto" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All status</option><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
    {loading ? <div className="flex justify-center py-16"><LoadingSpinner size="lg" /></div> : error ? <div className="bg-pg-surface border border-ui-border rounded-lg py-12 text-center"><p className="text-sm text-st-danger mb-4">{error}</p><button onClick={loadUsers} className="btn-secondary">Try again</button></div> : <div className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden"><div className="overflow-x-auto"><table className="data-table"><thead><tr><th>User</th><th className="hidden sm:table-cell">Role</th><th className="hidden md:table-cell">Joined</th><th>Status</th><th className="text-right">Actions</th></tr></thead><tbody>{filtered.length === 0 ? <tr><td colSpan={5} className="text-center py-12 text-sm text-ink-muted">{users.length ? 'No users match your filters.' : 'No users found.'}</td></tr> : filtered.map((person) => <tr key={person._id}><td><div className="flex items-center gap-2.5"><div className="w-7 h-7 rounded-full bg-accent-light flex items-center justify-center text-accent text-xs font-bold flex-shrink-0">{person.name[0]?.toUpperCase()}</div><div><p className="text-sm font-medium text-ink">{person.name}{person._id === currentUser?._id ? ' (you)' : ''}</p><p className="text-2xs text-ink-muted">{person.email}</p></div></div></td><td className="hidden sm:table-cell"><span className={person.role === 'instructor' ? 'badge badge-blue' : person.role === 'admin' ? 'badge badge-yellow' : 'badge badge-gray'}>{person.role}</span></td><td className="hidden md:table-cell text-ink-muted text-xs">{new Date(person.createdAt).toLocaleDateString()}</td><td><span className={person.isActive ? 'badge badge-green' : 'badge badge-red'}>{person.isActive ? 'Active' : 'Inactive'}</span></td><td className="text-right"><div className="relative inline-block"><button onClick={() => setOpenMenu(openMenu === person._id ? null : person._id)} className="btn-icon" aria-label={`Actions for ${person.name}`}><MoreHorizontal className="w-4 h-4" /></button>{openMenu === person._id && <div className="absolute right-0 top-8 w-44 bg-pg-surface border border-ui-border shadow-elevated rounded-lg py-1 z-20 animate-slide-down"><div className="px-3 py-1.5 border-b border-ui-border"><p className="text-2xs text-ink-muted uppercase tracking-wider font-semibold">Change role</p></div>{['learner', 'instructor', 'admin'].filter((role) => role !== person.role && (person._id !== currentUser?._id || role === 'admin')).map((role) => <button key={role} onClick={() => updateUser(person, { role }, 'User role updated')} className="w-full text-left px-3 py-2 text-sm hover:bg-pg-canvas capitalize">{role}</button>)}<div className="border-t border-ui-border my-1" /><button disabled={person._id === currentUser?._id} onClick={() => updateUser(person, { isActive: !person.isActive }, `User ${person.isActive ? 'deactivated' : 'activated'}`)} className={`w-full text-left px-3 py-2 text-sm hover:bg-pg-canvas disabled:opacity-40 ${person.isActive ? 'text-st-danger' : 'text-st-success'}`}>{person.isActive ? 'Deactivate' : 'Activate'}</button></div>}</div></td></tr>)}</tbody></table></div><div className="px-5 py-3 border-t border-ui-border bg-pg-canvas"><p className="text-xs text-ink-muted">Showing {filtered.length} of {users.length} users</p></div></div>}
  </div>;
}
