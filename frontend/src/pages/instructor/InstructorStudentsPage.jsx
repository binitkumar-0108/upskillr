import { useEffect, useState } from 'react';
import { courseService } from '../../api/courseService';
import { instructorService } from '../../api/instructorService';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import toast from 'react-hot-toast';

const lastSeenLabel = (value) => {
  if (!value) return '—';
  const then = new Date(value);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const days = Math.floor((startOfToday.getTime() - new Date(then).setHours(0, 0, 0, 0)) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
};

export default function InstructorStudentsPage() {
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState('');
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [studentsLoading, setStudentsLoading] = useState(false);

  useEffect(() => {
    courseService.getAll().then(data => {
      setCourses(data);
      if (data.length > 0) setSelectedCourse(data[0]._id);
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedCourse) { setStudents([]); return undefined; }
    let active = true;
    setStudentsLoading(true);
    instructorService.getCourseStudents(selectedCourse)
      .then((rows) => { if (active) setStudents(rows); })
      .catch((err) => { if (active) { setStudents([]); toast.error(err.response?.data?.message || 'Could not load students'); } })
      .finally(() => { if (active) setStudentsLoading(false); });
    return () => { active = false; };
  }, [selectedCourse]);

  if (loading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;

  const completedCount = students.filter(s => s.progress === 100).length;
  const avgProgress = students.length ? Math.round(students.reduce((s,x)=>s+x.progress,0)/students.length) : 0;

  return (
    <div className="page-chrome animate-fade-in">
      <div className="page-header">
        <div>
          <p className="breadcrumb">Instructor</p>
          <h1 className="page-title">Students</h1>
        </div>
      </div>

      {courses.length === 0 ? (
        <div className="bg-pg-surface border border-ui-border rounded-lg">
          <div className="empty-state"><p className="empty-state-title">No courses to show students for</p></div>
        </div>
      ) : (
        <>
          <div className="mb-4 max-w-xs">
            <label className="field-label">Select course</label>
            <select className="field" value={selectedCourse} onChange={e=>setSelectedCourse(e.target.value)}>
              {courses.map(c=><option key={c._id} value={c._id}>{c.title}</option>)}
            </select>
          </div>

          {/* Summary strip */}
          <div className="bg-pg-surface border border-ui-border rounded-lg p-4 mb-4 flex flex-wrap gap-4 sm:gap-8">
            <div>
              <p className="text-2xl font-bold text-ink">{students.length}</p>
              <p className="text-xs text-ink-secondary">Enrolled</p>
            </div>
            <div className="w-px bg-ui-border self-stretch hidden sm:block" />
            <div>
              <p className="text-2xl font-bold text-ink">{completedCount}</p>
              <p className="text-xs text-ink-secondary">Completed</p>
            </div>
            <div className="w-px bg-ui-border self-stretch hidden sm:block" />
            <div>
              <p className="text-2xl font-bold text-ink">{avgProgress}%</p>
              <p className="text-xs text-ink-secondary">Avg. progress</p>
            </div>
          </div>

          <div className="bg-pg-surface border border-ui-border rounded-lg overflow-x-auto">
            {studentsLoading ? (
              <div className="py-16 flex justify-center"><LoadingSpinner /></div>
            ) : students.length === 0 ? (
              <div className="empty-state"><p className="empty-state-title">No students enrolled yet</p><p className="empty-state-desc">Enrolments for this course will appear here.</p></div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th className="hidden sm:table-cell">Progress</th>
                    <th className="hidden md:table-cell">Last seen</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map(s => (
                    <tr key={s._id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-accent-light flex items-center justify-center
                                          text-accent text-xs font-bold flex-shrink-0">
                            {s.name?.[0]?.toUpperCase() || '?'}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-ink">{s.name}</p>
                            <p className="text-2xs text-ink-muted">{s.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden sm:table-cell">
                        <div className="flex items-center gap-2 w-36">
                          <div className="flex-1 progress-track">
                            <div className="progress-fill" style={{ width:`${s.progress}%` }} />
                          </div>
                          <span className="text-2xs text-ink-muted w-7">{s.progress}%</span>
                        </div>
                      </td>
                      <td className="hidden md:table-cell text-ink-muted text-xs">{lastSeenLabel(s.lastActiveAt)}</td>
                      <td>
                        <span className={s.progress === 100 ? 'badge badge-green' : 'badge badge-blue'}>
                          {s.progress === 100 ? 'Completed' : 'In Progress'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
