import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { courseService } from '../../api/courseService';
import { videoService } from '../../api/videoService';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Modal from '../../components/common/Modal';
import VideoPublisher from '../../components/common/VideoPublisher';
import AssessmentEditor from '../../components/common/AssessmentEditor';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { ArrowLeft, Plus, Trash2, Edit2, Layers, Video, GripVertical, Save, ClipboardList } from 'lucide-react';

export default function CourseBuilderPage() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const [course, setCourse] = useState(null);
  const [videos, setVideos] = useState([]);
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [addVideoOpen, setAddVideoOpen] = useState(false);
  const [videoForm, setVideoForm] = useState({ title:'', youtubeUrl:'', description:'', module:'' });
  const [addingVideo, setAddingVideo] = useState(false);
  const [editVideo, setEditVideo] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [newModTitle, setNewModTitle] = useState('');
  const [addingMod, setAddingMod] = useState(false);
  const [editingModule, setEditingModule] = useState(null);
  const [moduleTitle, setModuleTitle] = useState('');
  const [viewingVideo, setViewingVideo] = useState(null);
  const [viewRows, setViewRows] = useState([]);
  const [viewsLoading, setViewsLoading] = useState(false);
  const [viewsError, setViewsError] = useState('');
  const [editCourseOpen, setEditCourseOpen] = useState(false);
  const [courseForm, setCourseForm] = useState({ title: '', description: '', category: '' });
  const [savingCourse, setSavingCourse] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [assessmentVideo, setAssessmentVideo] = useState(null);
  const { user } = useAuth();

  useEffect(() => {
    Promise.all([courseService.getById(courseId), videoService.getByCourse(courseId)])
      .then(([c, v]) => {
        setCourse(c);
        setVideos(v);
        setModules(c.modules || []);
      })
      .catch((err) => { setLoadError(err.response?.data?.message || 'Failed to load course'); toast.error('Failed to load course'); })
      .finally(() => setLoading(false));
  }, [courseId]);

  const saveMods = async next => {
    const saved = await courseService.update(courseId, { modules: next.map(m => ({ _id: m._id, title: m.title })) });
    setModules(saved.modules || []);
    return saved.modules || [];
  };
  const getModForVideo = vId => videos.find(v => v._id === vId)?.module || '';
  const setModForVideo = async (vId, mId) => {
    try { const updated = await videoService.update(vId, { module: mId || null }); setVideos(v => v.map(item => item._id === updated._id ? updated : item)); }
    catch (err) { toast.error(err.response?.data?.message || 'Failed to update video module'); }
  };

  const handleAddMod = async () => {
    if (!newModTitle.trim()) { toast.error('Module title required'); return; }
    try { await saveMods([...modules, { title:newModTitle.trim() }]); setNewModTitle(''); setAddingMod(false); toast.success('Module added'); }
    catch (err) { toast.error(err.response?.data?.message || 'Failed to add module'); }
  };

  const handleDeleteMod = async id => { try { await saveMods(modules.filter(m=>m._id!==id)); toast.success('Module removed'); } catch { toast.error('Failed to remove module'); } };

  const handleRenameModule = async () => {
    if (!moduleTitle.trim()) return toast.error('Module name is required');
    try { await saveMods(modules.map(m => m._id === editingModule._id ? { ...m, title: moduleTitle.trim() } : m)); setEditingModule(null); toast.success('Module updated'); }
    catch (err) { toast.error(err.response?.data?.message || 'Failed to update module'); }
  };

  const handleSaveCourse = async () => {
    if (!courseForm.title.trim()) return toast.error('Course title is required');
    setSavingCourse(true);
    try {
      const saved = await courseService.update(courseId, { title: courseForm.title.trim(), description: courseForm.description.trim(), category: courseForm.category.trim() });
      setCourse(saved); setEditCourseOpen(false); toast.success('Course details updated');
    } catch (err) { toast.error(err.response?.data?.message || 'Could not update course details'); }
    finally { setSavingCourse(false); }
  };

  const handlePublicationToggle = async () => {
    if (course.isPublished && !window.confirm('Unpublish this course? New students will not find or enroll in it; current learners keep access.')) return;
    setPublishing(true);
    try {
      const saved = await courseService.setPublished(courseId, !course.isPublished);
      setCourse(saved);
      toast.success(saved.isPublished ? 'Course published' : 'Course unpublished');
    } catch (err) { toast.error(err.response?.data?.message || 'Could not update course publication'); }
    finally { setPublishing(false); }
  };

  const handleShowViews = async video => {
    setViewingVideo(video); setViewsLoading(true); setViewsError(''); setViewRows([]);
    try { setViewRows(await videoService.getViews(video._id)); }
    catch (err) { setViewsError(err.response?.data?.message || 'Failed to load student views'); }
    finally { setViewsLoading(false); }
  };

  const handleAddVideo = async () => {
    if (!videoForm.title.trim() || !videoForm.youtubeUrl.trim()) { toast.error('Title and URL required'); return; }
    setAddingVideo(true);
    try {
      const v = await videoService.add(courseId, {
        title: videoForm.title.trim(),
        youtubeUrl: videoForm.youtubeUrl.trim(),
        description: videoForm.description.trim(),
        module: videoForm.module || null,
      });
      setVideos(p=>[...p,v]);
      setAddVideoOpen(false);
      setVideoForm({ title:'', youtubeUrl:'', description:'', module:'' });
      toast.success('Video added');
    } catch (err) { toast.error(err.response?.data?.message||'Failed to add video'); }
    finally { setAddingVideo(false); }
  };

  const handleDeleteVideo = async v => {
    try { await videoService.remove(v._id); setVideos(p=>p.filter(x=>x._id!==v._id)); toast.success('Video deleted'); }
    catch { toast.error('Failed to delete'); }
  };

  const handleSaveEdit = async () => {
    try {
      const updated = await videoService.update(editVideo._id, { title:editForm.title, description:editForm.description, order:editForm.order });
      setVideos(p=>p.map(v=>v._id===updated._id?updated:v));
      setEditVideo(null); toast.success('Video updated');
    } catch { toast.error('Failed to update'); }
  };

  const handleAssessmentSaved = async () => {
    try { setVideos(await videoService.getByCourse(courseId)); }
    catch { toast.error('Failed to refresh videos'); }
  };

  const handleDeleteCourse = async () => {
    if (!window.confirm('Delete this course and all its videos?')) return;
    try { await courseService.remove(courseId); toast.success('Course deleted'); navigate('/instructor/courses'); }
    catch { toast.error('Failed to delete course'); }
  };

  if (loading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;
  if (loadError) return <div className="page-chrome py-16 text-center"><p className="text-sm text-st-danger mb-4">{loadError}</p><button onClick={() => navigate('/instructor/courses')} className="btn-secondary">Back to courses</button></div>;
  if (!course) return null;

  const assessmentTotal = videos.filter(v => v.hasAssessment).length;

  return (
    <div className="page-chrome animate-fade-in">
      {/* Header */}
      <div className="mb-6">
        <button onClick={() => navigate('/instructor/courses')}
          className="btn-ghost btn-sm flex items-center gap-1.5 mb-4 -ml-2">
          <ArrowLeft className="w-4 h-4" /> Back to courses
        </button>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="page-title">{course.title}</h1>
            <p className="text-sm text-ink-secondary mt-0.5">
              {course.category && <><span className="font-medium">{course.category}</span> · </>}
              {videos.length} video{videos.length!==1?'s':''} · {assessmentTotal} assessment{assessmentTotal!==1?'s':''} · {modules.length} module{modules.length!==1?'s':''}
            </p>
            <span className={`badge mt-2 inline-flex ${course.isPublished ? 'badge-green' : 'badge-yellow'}`}>{course.isPublished ? 'Published' : 'Draft'}</span>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button onClick={() => { setCourseForm({ title: course.title, description: course.description || '', category: course.category || '' }); setEditCourseOpen(true); }} className="btn-secondary btn-sm"><Edit2 className="w-3.5 h-3.5" /> Edit details</button>
            <button onClick={handlePublicationToggle} disabled={publishing} className={course.isPublished ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}>{publishing ? 'Saving…' : course.isPublished ? 'Unpublish' : 'Publish course'}</button>
            <button onClick={() => setAddVideoOpen(true)} className="btn-primary">
              <Plus className="w-4 h-4" /> Add Video
            </button>
            <button onClick={handleDeleteCourse} className="btn-danger">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Videos list */}
        <div className="lg:col-span-2">
          <div className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-ui-border">
              <div className="flex items-center gap-2">
                <Video className="w-4 h-4 text-ink-secondary" />
                <h2 className="text-sm font-semibold text-ink">Videos ({videos.length})</h2>
              </div>
              <button onClick={() => setAddVideoOpen(true)} className="btn-secondary btn-sm">
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>

            {videos.length === 0 ? (
              <div className="empty-state">
                <Video className="empty-state-icon" />
                <p className="empty-state-title">No videos yet</p>
                <p className="empty-state-desc mb-4">Add YouTube videos to build your curriculum</p>
                <button onClick={() => setAddVideoOpen(true)} className="btn-primary btn-sm">
                  <Plus className="w-3.5 h-3.5" /> Add first video
                </button>
              </div>
            ) : (
              <div className="divide-y divide-ui-border">
                {videos.map((v, i) => (
                  <div key={v._id} className="flex items-center gap-3 px-5 py-3.5 hover:bg-pg-canvas group">
                    <GripVertical className="w-4 h-4 text-ink-muted flex-shrink-0 cursor-grab" />
                    <div className="w-8 h-8 rounded bg-pg-canvas border border-ui-border flex items-center justify-center
                                    text-xs font-medium text-ink-muted flex-shrink-0">
                      {i + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-ink truncate">
                        {v.title}
                        {v.hasAssessment && <span className="badge badge-blue ml-2 align-middle">Assessment</span>}
                      </p>
                      {v.description && <p className="text-2xs text-ink-muted truncate mt-0.5">{v.description}</p>}
                      <VideoPublisher addedBy={v.addedBy} />
                    </div>
                    {modules.length > 0 && (
                      <select
                        className="field text-xs py-1 w-32 hidden sm:block"
                        value={getModForVideo(v._id) || ''}
                        onChange={e => setModForVideo(v._id, e.target.value)}
                      >
                        <option value="">No module</option>
                        {modules.map(m => <option key={m._id} value={m._id}>{m.title}</option>)}
                      </select>
                    )}
                    <div className="flex items-center gap-1">
                      <button onClick={() => setAssessmentVideo(v)} title="Add or edit assessment"
                        className={`btn-icon ${v.hasAssessment ? 'text-accent' : 'text-ink-secondary'}`}>
                        <ClipboardList className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => navigate(`/learn/${courseId}?video=${v._id}`)} title="Play video" className="btn-icon text-ink-secondary"><Video className="w-3.5 h-3.5" /></button>
                      {(user?.role === 'instructor' || user?.role === 'admin' || user?.role === 'superAdmin') && <button onClick={() => handleShowViews(v)} title="Student views" className="btn-icon text-ink-secondary text-xs">Views</button>}
                      <button onClick={() => { setEditVideo(v); setEditForm({ title:v.title, description:v.description||'', order:v.order }); }}
                        className="btn-icon text-ink-secondary">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDeleteVideo(v)}
                        className="btn-icon text-st-danger hover:bg-st-danger-b">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <p className="text-2xs text-ink-muted mt-2 flex items-center gap-1.5">
            <ClipboardList className="w-3 h-3" /> Use the assessment icon on a video to write its questions, options and correct answers.
          </p>
        </div>

        {/* Modules panel */}
        <div className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden h-fit">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-ui-border">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-ink-secondary" />
              <h2 className="text-sm font-semibold text-ink">Modules</h2>
            </div>
            <button onClick={() => setAddingMod(v=>!v)} className="btn-secondary btn-sm">
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {addingMod && (
            <div className="px-5 py-3 border-b border-ui-border bg-pg-canvas">
              <div className="flex gap-2">
                <input className="field flex-1 text-sm" placeholder="Module title…"
                  value={newModTitle} onChange={e => setNewModTitle(e.target.value)}
                  onKeyDown={e => e.key==='Enter' && handleAddMod()} autoFocus />
                <button onClick={handleAddMod} className="btn-primary btn-sm">Add</button>
              </div>
            </div>
          )}

          {modules.length === 0 ? (
            <div className="px-5 py-8 text-center">
              <p className="text-sm text-ink-secondary">No modules yet</p>
              <p className="text-xs text-ink-muted mt-1">Group videos into modules for better organization</p>
            </div>
          ) : (
            <div className="divide-y divide-ui-border">
              {modules.map((m, i) => (
                <div key={m._id} className="flex items-center justify-between px-5 py-3 group hover:bg-pg-canvas">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-medium text-ink-muted w-4">{i+1}</span>
                    <span className="text-sm text-ink">{m.title}</span>
                    <span className="text-2xs text-ink-muted">
                      ({videos.filter(v => getModForVideo(v._id) === m._id).length})
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => { setEditingModule(m); setModuleTitle(m.title); }} className="btn-icon text-ink-secondary" title="Rename module"><Edit2 className="w-3.5 h-3.5" /></button>
                    <button onClick={() => handleDeleteMod(m._id)} className="btn-icon text-st-danger hover:bg-st-danger-b"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal open={editCourseOpen} onClose={() => setEditCourseOpen(false)} title="Edit Course Details">
        <div className="space-y-4">
          <label className="field-group"><span className="field-label">Course title *</span><input className="field" value={courseForm.title} onChange={(event) => setCourseForm((form) => ({ ...form, title: event.target.value }))} /></label>
          <label className="field-group"><span className="field-label">Description</span><textarea className="field resize-none h-28" value={courseForm.description} onChange={(event) => setCourseForm((form) => ({ ...form, description: event.target.value }))} /></label>
          <label className="field-group"><span className="field-label">Category</span><input className="field" value={courseForm.category} onChange={(event) => setCourseForm((form) => ({ ...form, category: event.target.value }))} /></label>
          <div className="flex gap-3"><button onClick={handleSaveCourse} disabled={savingCourse} className="btn-primary flex-1">{savingCourse ? 'Saving…' : 'Save details'}</button><button onClick={() => setEditCourseOpen(false)} className="btn-secondary">Cancel</button></div>
        </div>
      </Modal>

      {/* Add Video Modal */}
      <Modal open={addVideoOpen} onClose={() => setAddVideoOpen(false)} title="Add Video">
        <div className="space-y-4">
          <div className="field-group">
            <label className="field-label">Video title *</label>
            <input className="field" placeholder="e.g. Introduction to React Hooks"
              value={videoForm.title} onChange={e=>setVideoForm(p=>({...p,title:e.target.value}))} />
          </div>
          <div className="field-group">
            <label className="field-label">YouTube URL *</label>
            <input className="field" placeholder="https://www.youtube.com/watch?v=…"
              value={videoForm.youtubeUrl} onChange={e=>setVideoForm(p=>({...p,youtubeUrl:e.target.value}))} />
          </div>
          {modules.length > 0 && (
            <div className="field-group">
              <label className="field-label">Module</label>
              <select className="field" value={videoForm.module} onChange={e=>setVideoForm(p=>({...p,module:e.target.value}))}>
                <option value="">No module</option>
                {modules.map(m => <option key={m._id} value={m._id}>{m.title}</option>)}
              </select>
            </div>
          )}
          <div className="field-group">
            <label className="field-label">Description</label>
            <textarea className="field resize-none h-20" placeholder="Short description…"
              value={videoForm.description} onChange={e=>setVideoForm(p=>({...p,description:e.target.value}))} />
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={handleAddVideo} disabled={addingVideo} className="btn-primary flex-1">
              {addingVideo ? 'Adding…' : 'Add Video'}
            </button>
            <button onClick={() => setAddVideoOpen(false)} className="btn-secondary">Cancel</button>
          </div>
        </div>
      </Modal>

      {/* Edit Video Modal */}
      <Modal open={!!editVideo} onClose={() => setEditVideo(null)} title="Edit Video">
        {editVideo && (
          <div className="space-y-4">
            <div className="field-group">
              <label className="field-label">Title</label>
              <input className="field" value={editForm.title} onChange={e=>setEditForm(p=>({...p,title:e.target.value}))} />
            </div>
            <div className="field-group">
              <label className="field-label">Description</label>
              <textarea className="field resize-none h-20" value={editForm.description}
                onChange={e=>setEditForm(p=>({...p,description:e.target.value}))} />
            </div>
            <div className="field-group">
              <label className="field-label">Order</label>
              <input type="number" className="field w-24" value={editForm.order}
                onChange={e=>setEditForm(p=>({...p,order:parseInt(e.target.value)}))} />
            </div>
            <div className="flex gap-3 pt-2">
              <button onClick={handleSaveEdit} className="btn-primary flex-1 flex items-center justify-center gap-2">
                <Save className="w-4 h-4" /> Save
              </button>
              <button onClick={() => setEditVideo(null)} className="btn-secondary">Cancel</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!editingModule} onClose={() => setEditingModule(null)} title="Rename Module">
        <div className="space-y-4">
          <label className="field-group"><span className="field-label">Module name</span><input className="field" value={moduleTitle} onChange={e => setModuleTitle(e.target.value)} /></label>
          <div className="flex gap-3"><button onClick={handleRenameModule} className="btn-primary flex-1">Save changes</button><button onClick={() => setEditingModule(null)} className="btn-secondary">Cancel</button></div>
        </div>
      </Modal>

      <Modal open={!!viewingVideo} onClose={() => setViewingVideo(null)} title={`Students who viewed ${viewingVideo?.title || ''}`}>
        {viewsLoading ? <div className="py-8 flex justify-center"><LoadingSpinner /></div> : viewsError ? <p className="py-8 text-center text-sm text-st-danger">{viewsError}</p> : viewRows.length === 0 ? <p className="py-8 text-center text-sm text-ink-muted">No students have viewed this video yet.</p> : <div className="divide-y divide-ui-border max-h-80 overflow-y-auto">{viewRows.map(row => <div key={row.learner._id} className="py-3 flex items-center justify-between gap-3"><div><p className="text-sm font-medium text-ink">{row.learner.name}</p><p className="text-xs text-ink-muted">{row.learner.email}</p></div><div className="text-right text-xs text-ink-muted"><p>{row.views} view{row.views === 1 ? '' : 's'}</p><p>{new Date(row.lastViewedAt).toLocaleString()}</p></div></div>)}</div>}
      </Modal>

      <AssessmentEditor
        open={!!assessmentVideo}
        video={assessmentVideo}
        onClose={() => setAssessmentVideo(null)}
        onSaved={handleAssessmentSaved}
      />
    </div>
  );
}
