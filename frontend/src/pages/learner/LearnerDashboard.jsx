import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { courseService } from '../../api/courseService';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import CourseCard from '../../components/common/CourseCard';
import { videoService } from '../../api/videoService';
import { assessmentService } from '../../api/assessmentService';
import { progressService } from '../../api/progressService';
import { BookOpen, ArrowRight, CheckCircle } from 'lucide-react';

export default function LearnerDashboard() {
  const { user, getCourseProgress } = useAuth();
  const [courses, setCourses] = useState([]);
  const [enrolledCourses, setEnrolledCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([courseService.getAll(), courseService.getMyEnrollments(), progressService.getMyCourses().catch(() => [])])
      .then(async ([availableCourses, enrollmentRows, courseProgressRows]) => {
        if (!active) return;
        setCourses(availableCourses);
        const availableById = new Map(availableCourses.map((course) => [course._id, course]));
        const progressByCourse = new Map(courseProgressRows.map((row) => [row.courseId, row]));
        const enrolled = await Promise.all(enrollmentRows.filter((row) => row.course?._id).map(async ({ course }) => {
          const discoverableCourse = availableById.get(course._id);
          const serverProgress = progressByCourse.get(course._id);
          const courseVideos = (serverProgress || discoverableCourse?.videoCount !== undefined) ? null : await videoService.getByCourse(course._id).catch(() => []);
          const videoCount = serverProgress?.totalVideos ?? discoverableCourse?.videoCount ?? courseVideos.length;
          const courseAssessments = (serverProgress || discoverableCourse?.assessmentCount !== undefined) ? null : await assessmentService.getByCourse(course._id).catch(() => []);
          const assessmentCount = serverProgress?.totalAssessments ?? discoverableCourse?.assessmentCount ?? courseAssessments.length;
          return { ...course, videoCount, assessmentCount, serverProgress: serverProgress?.progress };
        }));
        if (active) setEnrolledCourses(enrolled);
      })
      .catch((err) => { if (active) setLoadError(err.response?.data?.message || 'Could not load your learning dashboard'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const enrolledIds    = new Set(enrolledCourses.map(course => course._id));
  const progressFor    = (c) => c.serverProgress ?? getCourseProgress(c._id, c.videoCount || 0, c.assessmentCount || 0);
  const completed      = enrolledCourses.filter(c => progressFor(c) === 100).length;
  const inProgress     = enrolledCourses.filter(c => { const p = progressFor(c); return p > 0 && p < 100; }).length;

  if (loading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;
  if (loadError) return <div className="page-chrome py-16 text-center"><p className="text-sm text-st-danger">{loadError}</p></div>;

  return (
    <div className="page-chrome animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Welcome back, {user?.name?.split(' ')[0]}</h1>
          <p className="text-sm text-ink-secondary mt-0.5">Your learning activity</p>
        </div>
        <Link to="/courses" className="btn-primary btn-sm">Browse Courses</Link>
      </div>

      {/* Summary strip */}
      {enrolledCourses.length > 0 && (
        <div className="bg-pg-surface border border-ui-border rounded-lg p-5 mb-6 grid grid-cols-2 sm:flex sm:flex-wrap gap-4 sm:gap-8">
          <div>
            <p className="text-3xl font-bold text-ink">{enrolledCourses.length}</p>
            <p className="text-xs text-ink-secondary mt-0.5">Courses enrolled</p>
          </div>
          <div className="w-px bg-ui-border self-stretch hidden sm:block" />
          <div>
            <p className="text-3xl font-bold text-ink">{inProgress}</p>
            <p className="text-xs text-ink-secondary mt-0.5">In progress</p>
          </div>
          <div className="w-px bg-ui-border self-stretch hidden sm:block" />
          <div>
            <p className="text-3xl font-bold text-ink">{completed}</p>
            <p className="text-xs text-ink-secondary mt-0.5 flex items-center gap-1">
              <CheckCircle className="w-3 h-3 text-st-success" /> Completed
            </p>
          </div>
        </div>
      )}

      {/* Continue learning */}
      {enrolledCourses.length > 0 && (
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-secondary">Continue Learning</h2>
            <Link to="/my-courses" className="text-xs text-accent hover:underline flex items-center gap-1">
              My courses <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {enrolledCourses.slice(0, 3).map(c => (
              <CourseCard key={c._id} course={c} enrolled progress={progressFor(c)} />
            ))}
          </div>
        </div>
      )}

      {/* Discover */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-secondary">
            {enrolledCourses.length > 0 ? 'Discover More' : 'Available Courses'}
          </h2>
          <Link to="/courses" className="text-xs text-accent hover:underline flex items-center gap-1">
            All courses <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        {courses.filter(c => !enrolledIds.has(c._id)).length === 0 ? (
          <div className="bg-pg-surface border border-ui-border rounded-lg">
            <div className="empty-state">
              <BookOpen className="empty-state-icon" />
              <p className="empty-state-title">{enrolledCourses.length > 0 ? 'No additional courses available' : 'No courses available yet'}</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.filter(c => !enrolledIds.has(c._id)).slice(0, 6).map(c => (
              <CourseCard key={c._id} course={c} enrolled={false} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
