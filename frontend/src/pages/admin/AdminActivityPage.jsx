import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Activity } from 'lucide-react';
import toast from 'react-hot-toast';
import { courseService } from '../../api/courseService';
import LoadingSpinner from '../../components/common/LoadingSpinner';

const dateLabel = (date) => new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function AdminActivityPage() {
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const summary = await courseService.getPlatformSummary(); setActivity(summary.activity || []); }
    catch (err) { setError(err.response?.data?.message || 'Could not load platform activity'); toast.error('Could not load platform activity'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;
  return <div className="page-chrome animate-fade-in">
    <Link to="/dashboard/admin" className="btn-ghost btn-sm flex items-center gap-1.5 mb-4 -ml-2"><ArrowLeft className="w-4 h-4" /> Back</Link>
    <div className="page-header"><div><p className="breadcrumb">Admin</p><h1 className="page-title">Platform Activity</h1><p className="text-sm text-ink-secondary mt-1">Recent account, course, publication and video viewing events.</p></div><Link to="/dashboard/admin" className="btn-secondary btn-sm">Dashboard</Link></div>
    {error ? <div className="bg-pg-surface border border-ui-border rounded-lg p-8 text-center"><p className="text-sm text-st-danger mb-3">{error}</p><button onClick={load} className="btn-secondary btn-sm">Try again</button></div> : activity.length === 0 ? <div className="empty-state bg-pg-surface border border-ui-border rounded-lg"><Activity className="empty-state-icon" /><p className="empty-state-title">No recent activity</p></div> : <section className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden"><div className="divide-y divide-ui-border">{activity.map((item) => <article key={item.id} className="px-5 py-4 flex items-start gap-3"><span className="mt-1 w-2 h-2 rounded-full bg-accent flex-shrink-0" /><div className="flex-1 min-w-0"><p className="text-sm text-ink">{item.text}</p><p className="text-xs text-ink-muted mt-1">{dateLabel(item.at)}</p></div><span className="badge badge-gray capitalize">{item.type}</span></article>)}</div></section>}
  </div>;
}
