import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { courseService } from '../../api/courseService';
import { videoService } from '../../api/videoService';
import { assessmentService } from '../../api/assessmentService';
import CourseCard from '../../components/common/CourseCard';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { BookOpen, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function MyCoursesPage() {
  const { getCourseProgress } = useAuth();
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    courseService.getMyEnrollments()
      .then(async (enrollments) => {
        if (!active) return;
        const enrolledCourses = await Promise.all(enrollments.filter((row) => row.course?._id).map(async ({ course }) => {
          const [videos, assessments] = await Promise.all([
            videoService.getByCourse(course._id).catch(() => []),
            assessmentService.getByCourse(course._id).catch(() => []),
          ]);
          return { ...course, videoCount: videos.length, assessmentCount: assessments.length };
        }));
        if (active) setCourses(enrolledCourses);
      })
      .catch((err) => { if (active) setLoadError(err.response?.data?.message || 'Could not load your courses'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;

  return (
    <div className="page-chrome animate-fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Learning</h1>
          <p className="text-sm text-ink-secondary mt-0.5">{courses.length} enrolled course{courses.length !== 1 ? 's' : ''}</p>
        </div>
        <Link to="/courses" className="btn-secondary btn-sm">Browse more</Link>
      </div>

      {loadError ? <p className="py-12 text-center text-sm text-st-danger">{loadError}</p> : courses.length === 0 ? (
        <div className="bg-pg-surface border border-ui-border rounded-lg">
          <div className="empty-state">
            <BookOpen className="empty-state-icon" />
            <p className="empty-state-title">No enrolled courses</p>
            <p className="empty-state-desc mb-4">Browse the catalog and enroll in something</p>
            <Link to="/courses" className="btn-primary btn-sm inline-flex items-center gap-1.5">
              <ArrowRight className="w-3.5 h-3.5" /> Browse courses
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {courses.map(c => (
            <CourseCard key={c._id} course={c} enrolled progress={getCourseProgress(c._id, c.videoCount || 0, c.assessmentCount || 0)} />
          ))}
        </div>
      )}
    </div>
  );
}
