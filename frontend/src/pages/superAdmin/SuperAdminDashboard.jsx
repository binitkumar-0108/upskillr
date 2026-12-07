import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { courseService } from '../../api/courseService';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { ArrowRight } from 'lucide-react';
import InstructorVerificationPanel from '../../components/admin/InstructorVerificationPanel';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dateLabel = (date) => new Date(date).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function SuperAdminDashboard() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = () => { setLoading(true); setError(''); courseService.getPlatformSummary().then(setSummary).catch((err) => setError(err.response?.data?.message || 'Could not load platform data')).finally(() => setLoading(false)); };
  useEffect(load, []);
  if (loading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;
  if (error) return <div className="page-chrome py-16 text-center"><p className="text-sm text-st-danger mb-4">{error}</p><button onClick={load} className="btn-primary">Try again</button></div>;
  const counts = summary.counts;
  const maxTrend = Math.max(1, ...summary.enrollmentTrend);
  return <div className="page-chrome animate-fade-in">
    <div className="page-header"><div><h1 className="page-title">Platform Overview</h1><p className="text-sm text-ink-secondary mt-0.5">UpSkillr · Super Admin</p></div><div className="flex items-center gap-2"><Link to="/superadmin/institutes" className="btn-secondary btn-sm">Manage Institutes</Link><Link to="/superadmin/admins" className="btn-primary btn-sm">+ Add Admin</Link></div></div>
    <div className="bg-pg-surface border border-ui-border rounded-lg p-5 mb-6 flex flex-wrap gap-8">
      <div><p className="text-3xl font-bold text-ink">{counts.totalUsers.toLocaleString()}</p><p className="text-xs text-ink-secondary mt-0.5">Users ({counts.learnerCount} learners · {counts.instructorCount} instructors)</p></div><div className="w-px bg-border self-stretch" />
      <div><p className="text-3xl font-bold text-ink">{counts.totalCourses.toLocaleString()}</p><p className="text-xs text-ink-secondary mt-0.5">Courses ({counts.publishedCourses} published)</p></div><div className="w-px bg-border self-stretch hidden sm:block" />
      <div><p className="text-3xl font-bold text-ink">{counts.totalEnrollments.toLocaleString()}</p><p className="text-xs text-ink-secondary mt-0.5">Student enrollments</p></div><div className="w-px bg-border self-stretch hidden sm:block" />
      <div><p className="text-3xl font-bold text-ink">{(counts.adminCount + counts.superAdminCount).toLocaleString()}</p><p className="text-xs text-ink-secondary mt-0.5">Administrators</p></div>
    </div>
    <div className="grid lg:grid-cols-3 gap-6">
      <section className="lg:col-span-2 bg-pg-surface border border-ui-border rounded-lg overflow-hidden"><header className="flex items-center justify-between px-5 py-3.5 border-b border-ui-border"><h2 className="text-sm font-semibold text-ink">Recently joined users</h2><Link to="/superadmin/admins" className="text-xs text-accent hover:underline flex items-center gap-1">Manage admins <ArrowRight className="w-3 h-3" /></Link></header>
        {summary.recentUsers.length === 0 ? <p className="p-8 text-center text-sm text-ink-muted">No users have registered yet.</p> : <div className="overflow-x-auto"><table className="data-table"><thead><tr><th>Name</th><th className="hidden sm:table-cell">Email</th><th>Role</th><th className="hidden md:table-cell">Joined</th></tr></thead><tbody>{summary.recentUsers.map((u) => <tr key={u._id}><td className="text-sm font-medium text-ink">{u.name}</td><td className="hidden sm:table-cell text-xs text-ink-secondary">{u.email}</td><td><span className="badge badge-gray">{u.role}</span></td><td className="hidden md:table-cell text-xs text-ink-muted">{dateLabel(u.createdAt)}</td></tr>)}</tbody></table></div>}
      </section>
      <div className="space-y-6">
        <section className="bg-pg-surface border border-ui-border rounded-lg p-5"><h2 className="text-sm font-semibold text-ink mb-4">Monthly enrollments · {new Date().getFullYear()}</h2><div className="flex items-end gap-1 h-28">{summary.enrollmentTrend.map((value, i) => <div key={MONTHS[i]} className="flex-1 flex flex-col items-center gap-1"><div className="w-full rounded-sm bg-accent" style={{ height: `${(value / maxTrend) * 100}%`, minHeight: value ? 4 : 1, opacity: value ? 0.8 : 0.16 }} /><span className="text-2xs text-ink-muted">{MONTHS[i][0]}</span></div>)}</div><p className="text-2xs text-ink-muted mt-3">{summary.enrollmentTrend.reduce((a, b) => a + b, 0)} enrollments this year</p></section>
        <section className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden"><header className="px-5 py-3.5 border-b border-ui-border"><h2 className="text-sm font-semibold text-ink">Recent activity</h2></header>{summary.activity.length === 0 ? <p className="p-6 text-center text-sm text-ink-muted">No recent activity.</p> : <div className="divide-y divide-ui-border">{summary.activity.map((item) => <div key={item.id} className="px-5 py-3 flex gap-2.5"><div className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 bg-accent" /><div><p className="text-xs text-ink leading-snug">{item.text}</p><p className="text-2xs text-ink-muted mt-0.5">{dateLabel(item.at)}</p></div></div>)}</div>}</section>
      </div>
      <section className="lg:col-span-3 bg-pg-surface border border-ui-border rounded-lg overflow-hidden"><header className="flex items-center justify-between px-5 py-3.5 border-b border-ui-border"><h2 className="text-sm font-semibold text-ink">Recently created courses</h2><Link to="/superadmin/courses" className="text-xs text-accent hover:underline">All courses <ArrowRight className="inline w-3 h-3" /></Link></header>{summary.recentCourses.length === 0 ? <p className="p-8 text-center text-sm text-ink-muted">No courses have been created yet.</p> : <div className="divide-y divide-ui-border">{summary.recentCourses.map((c) => <div key={c._id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-medium text-ink">{c.title}</p><p className="text-xs text-ink-muted">{c.instructor?.name || 'Unknown instructor'} · {c.category || 'Uncategorized'}</p></div><span className={c.isPublished ? 'badge badge-green' : 'badge badge-yellow'}>{c.isPublished ? 'Published' : 'Draft'}</span></div>)}</div>}</section>
    </div>
    <div className="mt-6"><InstructorVerificationPanel /></div>
  </div>;
}
