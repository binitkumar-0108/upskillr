import { useCallback, useEffect, useState } from 'react';
import { courseService } from '../../api/courseService';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Modal from '../../components/common/Modal';
import DocumentsPanel from '../../components/common/DocumentsPanel';
import { Search, Eye, Trash2, RefreshCw, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [docsCourse, setDocsCourse] = useState(null);
  const navigate = useNavigate();

  const loadCourses = useCallback(async () => {
    setLoading(true); setError('');
    try { setCourses(await courseService.getAll()); }
    catch (err) { setError(err.response?.data?.message || 'Could not load courses'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadCourses(); }, [loadCourses]);

  useEffect(() => {
    let r = courses;
    if (search) r = r.filter(c => c.title.toLowerCase().includes(search.toLowerCase()));
    if (statusFilter !== 'all') r = r.filter(c => statusFilter === 'published' ? c.isPublished : !c.isPublished);
    setFiltered(r);
  }, [search, statusFilter, courses]);

  const handleDelete = async id => {
    if (!window.confirm('Remove this course from the platform?')) return;
    try {
      await courseService.remove(id);
      setCourses(p => p.filter(c => c._id !== id));
      toast.success('Course removed');
    } catch { toast.error('Failed to remove'); }
  };

  const handlePublication = async (course) => {
    const isPublished = !course.isPublished;
    if (!isPublished && !window.confirm('Unpublish this course? New students will not find or enroll in it; existing learners keep access.')) return;
    setUpdatingId(course._id);
    try {
      const saved = await courseService.setPublished(course._id, isPublished);
      setCourses((rows) => rows.map((row) => row._id === saved._id ? { ...row, isPublished: saved.isPublished } : row));
      toast.success(saved.isPublished ? 'Course published' : 'Course unpublished');
    } catch (err) { toast.error(err.response?.data?.message || 'Could not update course status'); }
    finally { setUpdatingId(''); }
  };

  if (loading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;

  return (
    <div className="page-chrome animate-fade-in">
      <div className="page-header">
        <div>
          <p className="breadcrumb">Admin</p>
          <h1 className="page-title">Courses</h1>
          <p className="text-sm text-ink-secondary mt-0.5">{courses.length} courses on the platform</p>
          <p className="text-xs text-ink-muted mt-1">Review course content, publisher, and publication status.</p>
          <p className="text-xs text-ink-muted">Student visibility also requires the course instructor to be verified.</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted" />
          <input className="field pl-9" placeholder="Search courses…" value={search} onChange={e=>setSearch(e.target.value)} />
        </div>
        <select className="field w-auto" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>
          <option value="all">All status</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>
      </div>

      {error ? <div className="bg-pg-surface border border-ui-border rounded-lg p-8 text-center"><p className="text-sm text-st-danger mb-3">{error}</p><button onClick={loadCourses} className="btn-secondary btn-sm"><RefreshCw className="w-3.5 h-3.5" /> Try again</button></div> : <div className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden">
        <div className="overflow-x-auto"><table className="data-table min-w-[760px]">
          <thead>
            <tr>
              <th>Course</th>
              <th className="hidden md:table-cell">Instructor</th>
              <th className="hidden sm:table-cell">Category</th>
              <th>Status</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-12 text-sm text-ink-muted">No courses found</td></tr>
            ) : filtered.map(c => (
              <tr key={c._id}>
                <td>
                  <p className="text-sm font-medium text-ink">{c.title}</p>
                  {c.description && <p className="text-2xs text-ink-muted mt-0.5 line-clamp-1">{c.description}</p>}
                </td>
                <td className="hidden md:table-cell"><p className="text-sm text-ink">{c.instructor?.name || 'Unknown instructor'}</p><p className="text-2xs text-ink-muted capitalize">{c.instructor?.role || 'Instructor'}{c.instructor?.verificationStatus && ` · ${c.instructor.verificationStatus}`}</p></td>
                <td className="hidden sm:table-cell">
                  {c.category ? <span className="badge badge-blue">{c.category}</span> : <span className="text-ink-muted text-xs">—</span>}
                </td>
                <td>
                  <span className={c.isPublished ? 'badge badge-green' : 'badge badge-yellow'}>
                    {c.isPublished ? 'Published' : 'Draft'}
                  </span>
                </td>
                <td className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button onClick={() => setDocsCourse(c)} className="btn-icon" title="Manage documents">
                      <FileText className="w-4 h-4" />
                    </button>
                    <button onClick={() => navigate(`/courses/${c._id}`)} className="btn-icon" data-tooltip="View">
                      <Eye className="w-4 h-4" />
                    </button>
                    <button onClick={() => handlePublication(c)} disabled={updatingId === c._id} className={`btn-secondary btn-sm ${updatingId === c._id ? 'opacity-50' : ''}`} title={c.isPublished ? 'Unpublish course' : 'Publish course'}>{updatingId === c._id ? 'Saving…' : c.isPublished ? 'Unpublish' : 'Publish'}</button>
                    <button onClick={() => handleDelete(c._id)} className="btn-icon text-st-danger hover:bg-st-danger-b" data-tooltip="Remove">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <div className="px-5 py-3 border-t border-ui-border bg-pg-canvas">
          <p className="text-xs text-ink-muted">Showing {filtered.length} of {courses.length} courses</p>
        </div>
      </div>}

      <Modal
        open={!!docsCourse}
        onClose={() => setDocsCourse(null)}
        title={docsCourse ? `Documents — ${docsCourse.title}` : 'Course Documents'}
        size="lg"
      >
        {docsCourse && (
          <DocumentsPanel
            courseId={docsCourse._id}
            canManage
            showCategorySelect
            compact
            title="Attached Documents"
            buttonLabel="Upload Document"
            emptyTitle="No documents attached to this course"
            emptyDescription="Upload PDF or DOCX brochures, guides, or information documents (max 50 MB)."
          />
        )}
      </Modal>
    </div>
  );
}
