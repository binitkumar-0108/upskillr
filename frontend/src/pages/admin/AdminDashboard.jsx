import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Activity as ActivityIcon } from 'lucide-react';
import { courseService } from '../../api/courseService';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import InstructorVerificationPanel from '../../components/admin/InstructorVerificationPanel';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dateLabel = (date) => new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export default function AdminDashboard() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setLoading(true); setError('');
    courseService.getPlatformSummary().then(setSummary).catch((err) => setError(err.response?.data?.message || 'Could not load dashboard data')).finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;
  if (error) return <div className="page-chrome py-16 text-center"><p className="text-sm text-st-danger mb-4">{error}</p><button onClick={load} className="btn-primary">Try again</button></div>;

  const { counts } = summary;
  const maxEnrollment = Math.max(1, ...summary.enrollmentTrend);
  return <div className="page-chrome animate-fade-in">
    <div className="page-header"><div><h1 className="page-title">Overview</h1><p className="text-sm text-ink-secondary mt-0.5">Admin dashboard · live platform data</p></div><div className="flex gap-2"><Link to="/admin/users" className="btn-secondary btn-sm">Manage Users</Link><Link to="/admin/courses" className="btn-primary btn-sm">View Courses</Link></div></div>
    <div className="bg-pg-surface border border-ui-border rounded-lg p-5 mb-6 flex flex-wrap gap-8">
      <div><p className="text-3xl font-bold text-ink">{counts.totalUsers.toLocaleString()}</p><p className="text-xs text-ink-secondary mt-0.5">Total users <span className="text-st-success font-medium">({counts.activeUserCount} active)</span></p></div><div className="w-px bg-border self-stretch" />
      <div><p className="text-3xl font-bold text-ink">{counts.instructorCount.toLocaleString()}</p><p className="text-xs text-ink-secondary mt-0.5">Instructors</p></div><div className="w-px bg-border self-stretch hidden sm:block" />
      <div><p className="text-3xl font-bold text-ink">{counts.publishedCourses.toLocaleString()}</p><p className="text-xs text-ink-secondary mt-0.5">Published courses</p></div><div className="w-px bg-border self-stretch hidden sm:block" />
      <div><p className="text-3xl font-bold text-ink">{counts.totalEnrollments.toLocaleString()}</p><p className="text-xs text-ink-secondary mt-0.5">Student enrollments</p></div>
    </div>
    <div className="grid lg:grid-cols-5 gap-6">
      <section className="lg:col-span-3 bg-pg-surface border border-ui-border rounded-lg overflow-hidden"><header className="flex items-center justify-between px-5 py-3.5 border-b border-ui-border"><h2 className="text-sm font-semibold text-ink">Recently joined users</h2><Link to="/admin/users" className="text-xs text-accent hover:underline flex items-center gap-1">All users <ArrowRight className="w-3 h-3" /></Link></header>
        {summary.recentUsers.length === 0 ? <p className="p-8 text-center text-sm text-ink-muted">No users have registered yet.</p> : <div className="overflow-x-auto"><table className="data-table"><thead><tr><th>Name</th><th className="hidden sm:table-cell">Role</th><th>Status</th><th className="hidden md:table-cell">Joined</th></tr></thead><tbody>{summary.recentUsers.map((user) => <tr key={user._id}><td><div className="flex items-center gap-2.5"><div className="w-6 h-6 rounded-full bg-accent-light flex items-center justify-center text-accent text-2xs font-bold flex-shrink-0">{user.name[0]?.toUpperCase()}</div><div><p className="text-sm font-medium text-ink">{user.name}</p><p className="text-2xs text-ink-muted hidden sm:block">{user.email}</p></div></div></td><td className="hidden sm:table-cell"><span className="badge badge-gray">{user.role}</span></td><td><span className={user.isActive ? 'badge badge-green' : 'badge badge-red'}>{user.isActive ? 'Active' : 'Inactive'}</span></td><td className="hidden md:table-cell text-ink-muted text-xs">{dateLabel(user.createdAt)}</td></tr>)}</tbody></table></div>}
      </section>
      <div className="lg:col-span-2 space-y-6">
        <section className="bg-pg-surface border border-ui-border rounded-lg p-5"><h2 className="text-sm font-semibold text-ink mb-1">Monthly enrollments</h2><p className="text-2xs text-ink-muted mb-4">{new Date().getFullYear()}</p><div className="flex items-end gap-1 h-24">{summary.enrollmentTrend.map((value, index) => <div key={MONTHS[index]} className="flex-1 flex flex-col items-center gap-1"><div className="w-full rounded-sm bg-accent" style={{ height: `${(value / maxEnrollment) * 100}%`, minHeight: value ? '3px' : '1px', opacity: value ? 0.85 : 0.16 }} /><span className="text-2xs text-ink-muted">{MONTHS[index][0]}</span></div>)}</div><p className="text-2xs text-ink-muted mt-3"><span className="font-semibold text-ink">{summary.enrollmentTrend.reduce((sum, value) => sum + value, 0)}</span> enrollments this year</p></section>
        <section className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden"><header className="flex items-center justify-between px-5 py-3.5 border-b border-ui-border"><h2 className="text-sm font-semibold text-ink">Courses</h2><Link to="/admin/courses" className="text-xs text-accent hover:underline">View all →</Link></header><div className="divide-y divide-ui-border">{summary.recentCourses.length === 0 ? <p className="px-5 py-8 text-center text-sm text-ink-muted">No courses yet</p> : summary.recentCourses.slice(0, 4).map((course) => <div key={course._id} className="flex items-center justify-between px-5 py-3 gap-2"><p className="text-sm text-ink font-medium truncate">{course.title}</p><span className={course.isPublished ? 'badge badge-green flex-shrink-0' : 'badge badge-yellow flex-shrink-0'}>{course.isPublished ? 'Published' : 'Draft'}</span></div>)}</div></section>
      </div>
    </div>
    <section className="mt-6 bg-pg-surface border border-ui-border rounded-lg overflow-hidden">
      <header className="flex items-center justify-between px-5 py-3.5 border-b border-ui-border"><div className="flex items-center gap-2"><ActivityIcon className="w-4 h-4 text-ink-secondary" /><h2 className="text-sm font-semibold text-ink">Recent platform activity</h2></div><Link to="/admin/activity" className="text-xs text-accent hover:underline">Activity view</Link></header>
      {summary.activity.length === 0 ? <p className="px-5 py-8 text-center text-sm text-ink-muted">No recent platform activity.</p> : <div className="divide-y divide-ui-border">{summary.activity.map((item) => <div key={item.id} className="px-5 py-3 flex items-center justify-between gap-4"><p className="text-sm text-ink">{item.text}</p><time className="text-2xs text-ink-muted whitespace-nowrap">{dateLabel(item.at)}</time></div>)}</div>}
    </section>
    <div className="mt-6"><InstructorVerificationPanel /></div>
  </div>;
}
