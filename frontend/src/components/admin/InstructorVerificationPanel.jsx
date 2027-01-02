import { useCallback, useEffect, useState } from 'react';
import { Search, RefreshCw, ShieldCheck, Clock3, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { instructorService } from '../../api/instructorService';
import LoadingSpinner from '../common/LoadingSpinner';

const statuses = ['pending', 'verified', 'unverified'];
const statusStyles = {
  pending: 'badge badge-yellow',
  verified: 'badge badge-green',
  unverified: 'badge badge-red',
};
const StatusIcon = ({ status }) => status === 'verified' ? <ShieldCheck className="w-3.5 h-3.5" /> : status === 'unverified' ? <ShieldAlert className="w-3.5 h-3.5" /> : <Clock3 className="w-3.5 h-3.5" />;

export default function InstructorVerificationPanel() {
  const [instructors, setInstructors] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState('');
  const load = useCallback(async (active = () => true) => {
    setLoading(true); setError('');
    try {
      const rows = await instructorService.listVerification({ search, status: filter });
      if (active()) { setInstructors(rows); setSelected(Object.fromEntries(rows.map((row) => [row._id, row.verificationStatus || 'pending']))); }
    } catch (err) { if (active()) setError(err.response?.data?.message || 'Could not load instructor verification data'); }
    finally { if (active()) setLoading(false); }
  }, [filter, search]);

  useEffect(() => {
    let active = true;
    load(() => active);
    return () => { active = false; };
  }, [load]);

  const save = async (instructor) => {
    const status = selected[instructor._id];
    if (status === instructor.verificationStatus) return;
    setSavingId(instructor._id);
    try {
      const saved = await instructorService.updateVerification(instructor._id, { status });
      if (filter === 'all') setInstructors((rows) => rows.map((row) => row._id === saved._id ? saved : row));
      else await load();
      setSelected((values) => ({ ...values, [instructor._id]: status }));
      toast.success(`Instructor marked ${status}`);
    } catch (err) { toast.error(err.response?.data?.message || 'Could not update verification status'); }
    finally { setSavingId(''); }
  };

  return (
    <section className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden">
      <header className="px-5 py-4 border-b border-ui-border">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div><h2 className="text-sm font-semibold text-ink">Instructor Verification</h2><p className="text-xs text-ink-muted mt-1">Verification controls student discovery and new enrollment; instructor tools stay available.</p></div>
          <span className="badge badge-gray">{instructors.length} shown</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted" /><input className="field pl-9" placeholder="Search instructors by name or email" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
          <select className="field sm:w-44" value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter instructors by verification status"><option value="all">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select>
          <button onClick={() => load()} className="btn-secondary btn-sm justify-center" title="Refresh instructors"><RefreshCw className="w-4 h-4" /></button>
        </div>
      </header>
      {loading ? <div className="py-12 flex justify-center"><LoadingSpinner /></div> : error ? <div className="p-8 text-center"><p className="text-sm text-st-danger mb-3">{error}</p><button onClick={() => load()} className="btn-secondary btn-sm">Try again</button></div> : instructors.length === 0 ? <p className="px-5 py-10 text-center text-sm text-ink-muted">No instructors match these filters.</p> : (
        <div className="overflow-x-auto"><table className="data-table verification-table"><thead><tr><th>Instructor</th><th>Verification</th><th>History</th><th className="text-right">Update status</th></tr></thead><tbody>
          {instructors.map((instructor) => {
            const status = instructor.verificationStatus || 'pending';
            const latest = instructor.verificationHistory?.at(-1);
            return <tr key={instructor._id}>
              <td><p className="text-sm font-medium text-ink">{instructor.name}</p><p className="text-xs text-ink-muted">{instructor.email}</p></td>
              <td><span className={`${statusStyles[status]} inline-flex items-center gap-1.5`}><StatusIcon status={status} />{status[0].toUpperCase() + status.slice(1)}</span></td>
              <td className="text-xs text-ink-secondary">{latest ? <><span>{latest.status[0].toUpperCase() + latest.status.slice(1)} by {latest.changedBy?.name || 'System'}</span><span className="block text-2xs text-ink-muted">{new Date(latest.changedAt).toLocaleString()}</span></> : 'No history'}</td>
              <td><div className="flex justify-end gap-2"><select className="field w-36 py-1.5 text-xs" value={selected[instructor._id] || status} onChange={(event) => setSelected((values) => ({ ...values, [instructor._id]: event.target.value }))} aria-label={`Set verification status for ${instructor.name}`}>{statuses.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select><button onClick={() => save(instructor)} disabled={savingId === instructor._id || (selected[instructor._id] || status) === status} className="btn-primary btn-sm disabled:opacity-50">{savingId === instructor._id ? 'Saving…' : 'Save'}</button></div></td>
            </tr>;
          })}
        </tbody></table></div>
      )}
    </section>
  );
}
