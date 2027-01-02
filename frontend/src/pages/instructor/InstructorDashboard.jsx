import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { courseService } from '../../api/courseService';
import { instructorService } from '../../api/instructorService';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { Plus, ArrowRight, BookOpen, BadgeCheck, Clock3, ShieldAlert } from 'lucide-react';
import VideoViewsPanel from '../../components/instructor/VideoViewsPanel';
import StudentProgressPanel from '../../components/instructor/StudentProgressPanel';

export default function InstructorDashboard() {
  const [courses, setCourses] = useState([]);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [verificationStatus, setVerificationStatus] = useState('pending');
  const [verificationError, setVerificationError] = useState('');

  useEffect(() => {
    Promise.allSettled([courseService.getAll(), instructorService.getMyVerification(), instructorService.getOverview()])
      .then(([coursesResult, verificationResult, overviewResult]) => {
        if (coursesResult.status === 'fulfilled') setCourses(coursesResult.value);
        if (verificationResult.status === 'fulfilled') setVerificationStatus(verificationResult.value.verificationStatus || 'pending');
        else setVerificationError('Verification status could not be loaded.');
        if (overviewResult.status === 'fulfilled') setOverview(overviewResult.value);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;

  return (
    <div className="page-chrome animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Overview</h1>
          <div className="flex flex-wrap items-center gap-2 mt-1"><p className="text-sm text-ink-secondary">Instructor workspace</p><span className={`badge ${verificationStatus === 'verified' ? 'badge-green' : verificationStatus === 'unverified' ? 'badge-red' : 'badge-yellow'} inline-flex items-center gap-1`}>
            {verificationStatus === 'verified' ? <BadgeCheck className="w-3 h-3" /> : verificationStatus === 'unverified' ? <ShieldAlert className="w-3 h-3" /> : <Clock3 className="w-3 h-3" />}
            Verification: {verificationStatus[0].toUpperCase() + verificationStatus.slice(1)}
          </span></div>
          {verificationError && <p className="text-xs text-st-danger mt-2">{verificationError}</p>}
          {verificationStatus !== 'verified' && <p className="text-xs text-ink-muted mt-2">You can continue building and publishing. Students can discover your published courses once your account is verified.</p>}
        </div>
        <Link to="/instructor/courses/new" className="btn-primary">
          <Plus className="w-4 h-4" /> New Course
        </Link>
      </div>

      {/* Summary */}
      <div className="bg-pg-surface border border-ui-border rounded-lg p-5 mb-6 grid grid-cols-2 sm:flex sm:flex-wrap gap-4 sm:gap-8">
        <div>
          <p className="text-3xl font-bold text-ink">{courses.length}</p>
          <p className="text-xs text-ink-secondary mt-0.5">Courses created</p>
        </div>
        <div className="w-px bg-ui-border self-stretch hidden sm:block" />
        <div>
          <p className="text-3xl font-bold text-ink">{courses.filter(c=>c.isPublished).length}</p>
          <p className="text-xs text-ink-secondary mt-0.5">Published</p>
        </div>
        <div className="w-px bg-ui-border self-stretch hidden sm:block" />
        <div>
          <p className="text-3xl font-bold text-ink">{overview?.activeStudents ?? 0}</p>
          <p className="text-xs text-ink-secondary mt-0.5">Active students</p>
        </div>
        <div className="w-px bg-ui-border self-stretch hidden sm:block" />
        <div>
          <p className="text-3xl font-bold text-ink">{overview?.avgRating ?? '—'}</p>
          <p className="text-xs text-ink-secondary mt-0.5">Avg. course rating</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-5 gap-6">
        {/* Course list */}
        <div className="lg:col-span-3 bg-pg-surface border border-ui-border rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-ui-border">
            <h2 className="text-sm font-semibold text-ink">Your Courses</h2>
            <Link to="/instructor/courses" className="text-xs text-accent hover:underline flex items-center gap-1">
              Manage <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {courses.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <BookOpen className="w-8 h-8 text-ink-muted mx-auto mb-3" />
              <p className="text-sm text-ink-secondary mb-3">No courses yet</p>
              <Link to="/instructor/courses/new" className="btn-primary btn-sm inline-flex">
                <Plus className="w-3.5 h-3.5" /> Create first course
              </Link>
            </div>
          ) : (
            <table className="data-table course-table">
              <thead><tr>
                <th>Title</th>
                <th className="hidden sm:table-cell">Category</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr></thead>
              <tbody>
                {courses.slice(0, 6).map(c => (
                  <tr key={c._id}>
                    <td>
                      <p className="text-sm font-medium text-ink line-clamp-1">{c.title}</p>
                    </td>
                    <td className="hidden sm:table-cell">
                      {c.category ? <span className="badge badge-gray">{c.category}</span> : <span className="text-ink-muted">—</span>}
                    </td>
                    <td>
                      <span className={c.isPublished ? 'badge badge-green' : 'badge badge-yellow'}>
                        {c.isPublished ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td className="text-right">
                      <Link to={`/instructor/courses/${c._id}/build`} className="text-xs text-accent hover:underline">
                        Build →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Right column */}
        <div className="lg:col-span-2 space-y-6">
          <StudentProgressPanel overview={overview} />
        </div>
      </div>

      <VideoViewsPanel overview={overview} />
    </div>
  );
}
