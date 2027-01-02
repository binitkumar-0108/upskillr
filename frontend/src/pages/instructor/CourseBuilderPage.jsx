import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { courseService } from '../../api/courseService';
import { videoService } from '../../api/videoService';
import { noteService } from '../../api/noteService';
import { assessmentService } from '../../api/assessmentService';
import { documentService, formatFileSize, triggerBlobDownload, validateDocumentFile } from '../../api/documentService';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Modal from '../../components/common/Modal';
import VideoPublisher from '../../components/common/VideoPublisher';
import AssessmentEditor from '../../components/common/AssessmentEditor';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Edit2,
  Video,
  Save,
  ClipboardList,
  FileText,
  Paperclip,
  Upload,
  X,
  Eye,
  Download,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';

export default function CourseBuilderPage() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const [course, setCourse] = useState(null);
  const [videos, setVideos] = useState([]);
  const [notes, setNotes] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [addVideoOpen, setAddVideoOpen] = useState(false);
  const [videoForm, setVideoForm] = useState({ title: '', youtubeUrl: '', description: '', withQuiz: false });
  const [addingVideo, setAddingVideo] = useState(false);
  const [editVideo, setEditVideo] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [noteEditor, setNoteEditor] = useState({ open: false, note: null });
  const [noteForm, setNoteForm] = useState({ title: '', content: '' });
  const [noteFile, setNoteFile] = useState(null);
  const [noteFileError, setNoteFileError] = useState('');
  const [removeExistingAttachment, setRemoveExistingAttachment] = useState(false);
  const [noteUploadProgress, setNoteUploadProgress] = useState(0);
  const [savingNote, setSavingNote] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [busyDocId, setBusyDocId] = useState('');
  const noteFileInputRef = useRef(null);
  const [assessmentEditor, setAssessmentEditor] = useState({ open: false, assessment: null, lecture: null });
  const [viewingVideo, setViewingVideo] = useState(null);
  const [viewRows, setViewRows] = useState([]);
  const [viewsLoading, setViewsLoading] = useState(false);
  const [viewsError, setViewsError] = useState('');
  const [editCourseOpen, setEditCourseOpen] = useState(false);
  const [courseForm, setCourseForm] = useState({ title: '', description: '', category: '' });
  const [savingCourse, setSavingCourse] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    Promise.all([
      courseService.getById(courseId),
      videoService.getByCourse(courseId),
      noteService.getByCourse(courseId).catch(() => []),
      assessmentService.getByCourse(courseId).catch(() => []),
    ])
      .then(([c, v, n, a]) => { setCourse(c); setVideos(v); setNotes(n); setAssessments(a); })
      .catch((err) => { setLoadError(err.response?.data?.message || 'Failed to load course'); toast.error('Failed to load course'); })
      .finally(() => setLoading(false));
  }, [courseId]);

  useEffect(() => {
    return () => {
      if (previewDoc?.url) URL.revokeObjectURL(previewDoc.url);
    };
  }, [previewDoc]);

  const refreshContent = async () => {
    const [v, a] = await Promise.all([
      videoService.getByCourse(courseId),
      assessmentService.getByCourse(courseId),
    ]);
    setVideos(v);
    setAssessments(a);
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
      });
      setVideos(p => [...p, v]);
      const wantsQuiz = videoForm.withQuiz;
      setAddVideoOpen(false);
      setVideoForm({ title: '', youtubeUrl: '', description: '', withQuiz: false });
      toast.success('Video added');
      if (wantsQuiz) setAssessmentEditor({ open: true, assessment: null, lecture: v });
    } catch (err) { toast.error(err.response?.data?.message || 'Failed to add video'); }
    finally { setAddingVideo(false); }
  };

  const handleDeleteVideo = async v => {
    if (!window.confirm(`Delete "${v.title}"? Its quiz is deleted too.`)) return;
    try {
      await videoService.remove(v._id);
      setVideos(p => p.filter(x => x._id !== v._id));
      setAssessments(p => p.filter(a => a.videoId !== v._id));
      toast.success('Video deleted');
    }
    catch { toast.error('Failed to delete'); }
  };

  const handleSaveEdit = async () => {
    try {
      const updated = await videoService.update(editVideo._id, { title: editForm.title, description: editForm.description, order: editForm.order });
      setVideos(p => p.map(v => v._id === updated._id ? updated : v));
      setEditVideo(null); toast.success('Video updated');
    } catch { toast.error('Failed to update'); }
  };

  const openNote = (note = null) => {
    setNoteForm({ title: note?.title || '', content: note?.content || '' });
    setNoteFile(null);
    setNoteFileError('');
    setRemoveExistingAttachment(false);
    setNoteUploadProgress(0);
    if (noteFileInputRef.current) noteFileInputRef.current.value = '';
    setNoteEditor({ open: true, note });
  };

  const closeNoteModal = () => {
    if (savingNote) return;
    setNoteEditor({ open: false, note: null });
    setNoteFile(null);
    setNoteFileError('');
    setRemoveExistingAttachment(false);
    setNoteUploadProgress(0);
    if (noteFileInputRef.current) noteFileInputRef.current.value = '';
  };

  const handleNoteFileSelect = (file) => {
    if (!file) return;
    const error = validateDocumentFile(file);
    if (error) {
      setNoteFileError(error);
      setNoteFile(null);
      if (noteFileInputRef.current) noteFileInputRef.current.value = '';
      return;
    }
    setNoteFileError('');
    setNoteFile(file);
    setRemoveExistingAttachment(false);
  };

  const handleRemoveSelectedFile = () => {
    setNoteFile(null);
    setNoteFileError('');
    if (noteFileInputRef.current) noteFileInputRef.current.value = '';
  };

  const handleSaveNote = async () => {
    if (!noteForm.title.trim()) return toast.error('Note title is required');
    if (!noteForm.content.trim()) return toast.error('Note content is required');
    if (noteFile) {
      const error = validateDocumentFile(noteFile);
      if (error) {
        setNoteFileError(error);
        return;
      }
    }

    setSavingNote(true);
    setNoteUploadProgress(0);
    try {
      let payload;
      if (noteFile || removeExistingAttachment) {
        payload = new FormData();
        payload.append('title', noteForm.title.trim());
        payload.append('content', noteForm.content.trim());
        if (noteFile) payload.append('file', noteFile);
        if (removeExistingAttachment && !noteFile) payload.append('removeAttachment', 'true');
      } else {
        payload = { title: noteForm.title.trim(), content: noteForm.content.trim() };
      }

      if (noteEditor.note) {
        const saved = await noteService.update(noteEditor.note._id, payload, noteFile ? setNoteUploadProgress : undefined);
        setNotes((prev) => prev.map((note) => (note._id === saved._id ? saved : note)));
        toast.success('Note updated');
      } else {
        const saved = await noteService.add(courseId, payload, noteFile ? setNoteUploadProgress : undefined);
        setNotes((prev) => [...prev, saved]);
        toast.success('Note added');
      }
      setSavingNote(false);
      closeNoteModal();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save the note');
      setNoteUploadProgress(0);
    } finally {
      setSavingNote(false);
    }
  };

  const handleViewAttachment = async (attachment) => {
    setBusyDocId(`${attachment._id}-view`);
    try {
      const { blob, contentType } = await documentService.fetchBlob(attachment._id, 'view');
      if (attachment.extension === 'pdf' || contentType.includes('pdf')) {
        if (previewDoc?.url) URL.revokeObjectURL(previewDoc.url);
        const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        setPreviewDoc({ attachment, url });
      } else {
        triggerBlobDownload(blob, attachment.originalName);
        toast.success('DOCX files download for viewing');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not open attachment');
    } finally {
      setBusyDocId('');
    }
  };

  const handleDownloadAttachment = async (attachment) => {
    setBusyDocId(`${attachment._id}-download`);
    try {
      const { blob } = await documentService.fetchBlob(attachment._id, 'download');
      triggerBlobDownload(blob, attachment.originalName);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not download attachment');
    } finally {
      setBusyDocId('');
    }
  };

  const closePreview = () => {
    if (previewDoc?.url) URL.revokeObjectURL(previewDoc.url);
    setPreviewDoc(null);
  };

  const handleDeleteNote = async (note) => {
    if (!window.confirm(`Delete note "${note.title}"?`)) return;
    try {
      await noteService.remove(note._id);
      setNotes((prev) => prev.filter((row) => row._id !== note._id));
      toast.success('Note deleted');
    } catch (err) { toast.error(err.response?.data?.message || 'Could not delete the note'); }
  };

  const handleDeleteAssessment = async (assessment) => {
    if (!window.confirm(`Delete assessment "${assessment.title}"? Learner attempts for it are removed too.`)) return;
    try {
      await assessmentService.remove(assessment._id);
      await refreshContent();
      toast.success('Assessment deleted');
    } catch (err) { toast.error(err.response?.data?.message || 'Could not delete the assessment'); }
  };

  const handleDeleteCourse = async () => {
    if (!window.confirm('Delete this course and all its videos, notes and assessments?')) return;
    try { await courseService.remove(courseId); toast.success('Course deleted'); navigate('/instructor/courses'); }
    catch { toast.error('Failed to delete course'); }
  };

  if (loading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;
  if (loadError) return <div className="page-chrome py-16 text-center"><p className="text-sm text-st-danger mb-4">{loadError}</p><button onClick={() => navigate('/instructor/courses')} className="btn-secondary">Back to courses</button></div>;
  if (!course) return null;

  const quizzes = assessments.filter((row) => row.videoId);
  const finalAssessments = assessments.filter((row) => !row.videoId);
  const quizFor = (videoId) => quizzes.find((row) => row.videoId === videoId) || null;
  const existingAttachment = noteEditor.note?.attachment && !removeExistingAttachment ? noteEditor.note.attachment : null;

  return (
    <div className="page-chrome animate-fade-in">
      {/* Header */}
      <div className="mb-6">
        <button onClick={() => navigate('/instructor/courses')}
          className="btn-ghost btn-sm flex items-center gap-1.5 mb-4 -ml-2">
          <ArrowLeft className="w-4 h-4" /> Back to courses
        </button>
        <div className="flex flex-col lg:flex-row items-start justify-between gap-4">
          <div>
            <h1 className="page-title">{course.title}</h1>
            <p className="text-sm text-ink-secondary mt-0.5">
              {course.category && <><span className="font-medium">{course.category}</span> · </>}
              {videos.length} video{videos.length !== 1 ? 's' : ''} · {quizzes.length} quiz{quizzes.length !== 1 ? 'zes' : ''} · {notes.length} note{notes.length !== 1 ? 's' : ''} · {finalAssessments.length} assessment{finalAssessments.length !== 1 ? 's' : ''}
            </p>
            <span className={`badge mt-2 inline-flex ${course.isPublished ? 'badge-green' : 'badge-yellow'}`}>{course.isPublished ? 'Published' : 'Draft'}</span>
          </div>
          <div className="flex flex-wrap items-center lg:justify-end gap-2">
            <button onClick={() => { setCourseForm({ title: course.title, description: course.description || '', category: course.category || '' }); setEditCourseOpen(true); }} className="btn-secondary btn-sm"><Edit2 className="w-3.5 h-3.5" /> Edit details</button>
            <button onClick={handlePublicationToggle} disabled={publishing} className={course.isPublished ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}>{publishing ? 'Saving…' : course.isPublished ? 'Unpublish' : 'Publish course'}</button>
            <button onClick={() => setAddVideoOpen(true)} className="btn-primary">
              <Plus className="w-4 h-4" /> Add Video
            </button>
            <button onClick={handleDeleteCourse} aria-label="Delete course" className="btn-danger">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {/* Videos */}
        <div className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 border-b border-ui-border">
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
                <div key={v._id} className="flex flex-wrap items-center gap-3 px-3 sm:px-5 py-3.5 hover:bg-pg-canvas group">
                  <div className="w-8 h-8 rounded bg-pg-canvas border border-ui-border flex items-center justify-center
                                  text-xs font-medium text-ink-muted flex-shrink-0">
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-ink truncate">
                      {v.title}
                      {quizFor(v._id) && <span className="badge badge-blue ml-2 align-middle">Quiz</span>}
                    </p>
                    {v.description && <p className="text-2xs text-ink-muted truncate mt-0.5">{v.description}</p>}
                    <VideoPublisher addedBy={v.addedBy} />
                  </div>
                  <div className="flex w-full flex-wrap items-center justify-between gap-0 sm:w-auto sm:gap-1">
                    <button onClick={() => navigate(`/learn/${courseId}?video=${v._id}`)} title="Play video" className="btn-icon text-ink-secondary"><Video className="w-3.5 h-3.5" /></button>
                    {(user?.role === 'instructor' || user?.role === 'admin' || user?.role === 'superAdmin') && <button onClick={() => handleShowViews(v)} title="Student views" className="btn-icon text-ink-secondary text-xs">Views</button>}
                    <button onClick={() => setAssessmentEditor({ open: true, assessment: quizFor(v._id), lecture: v })}
                      className="btn-secondary btn-xs sm:btn-sm" title={quizFor(v._id) ? 'Edit this video quiz' : 'Add a quiz for this video'}>
                      <ClipboardList className="w-3.5 h-3.5" /> {quizFor(v._id) ? 'Edit quiz' : 'Add quiz'}
                    </button>
                    <button onClick={() => { setEditVideo(v); setEditForm({ title: v.title, description: v.description || '', order: v.order }); }}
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

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Notes (includes optional PDF/DOCX attachment) */}
          <div className="h-fit overflow-hidden rounded-2xl border border-ui-border bg-pg-surface shadow-sm transition-shadow duration-300 hover:shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ui-border bg-gradient-to-r from-accent-light/70 via-pg-surface to-pg-surface px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-pg-surface text-accent shadow-sm ring-1 ring-accent/10">
                  <FileText className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold tracking-tight text-ink">Course notes</h2>
                  <p className="mt-0.5 text-xs text-ink-muted">{notes.length} resource{notes.length !== 1 ? 's' : ''} for your learners</p>
                </div>
              </div>
              <button onClick={() => openNote(null)} className="btn-primary btn-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                <Plus className="w-3.5 h-3.5" /> Add note
              </button>
            </div>
            {notes.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-light text-accent"><FileText className="h-5 w-5" /></span>
                <p className="text-sm font-semibold text-ink">No notes yet</p>
                <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-ink-muted">
                  Attach PDF or DOCX study guides, syllabus, or reference materials for enrolled learners.
                </p>
              </div>
            ) : (
              <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {notes.map((note) => (
                  <div key={note._id} className="group relative overflow-hidden rounded-xl border border-ui-border bg-pg-surface/70 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-accent/30 hover:bg-pg-surface hover:shadow-lg">
                    <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-accent/0 via-accent/50 to-emerald-400/0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="mb-2 flex items-center gap-2">
                          <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-accent-light text-accent"><FileText className="h-3.5 w-3.5" /></span>
                          <p className="truncate text-sm font-semibold tracking-tight text-ink">{note.title}</p>
                        </div>
                        <p className="line-clamp-3 text-xs leading-relaxed text-ink-muted">{note.content}</p>
                      </div>
                      <div className="flex flex-shrink-0 items-center gap-1">
                        <button onClick={() => openNote(note)} title="Edit note" aria-label={`Edit ${note.title}`} className="btn-icon text-ink-secondary transition-all duration-200 hover:-translate-y-0.5 hover:bg-accent-light hover:text-accent"><Edit2 className="w-3.5 h-3.5" /></button>
                        <button onClick={() => handleDeleteNote(note)} title="Delete note" aria-label={`Delete ${note.title}`} className="btn-icon text-st-danger transition-all duration-200 hover:-translate-y-0.5 hover:bg-st-danger-b"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>

                    {note.attachment && (
                      <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-ui-border bg-pg-canvas/80 px-3 py-2.5 transition-colors group-hover:border-accent/20">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-pg-surface text-accent"><Paperclip className="w-3.5 h-3.5" /></span>
                          <span className="truncate text-xs font-medium text-ink">{note.attachment.originalName}</span>
                          <span className={`badge uppercase flex-shrink-0 ${note.attachment.extension === 'pdf' ? 'badge-red' : 'badge-blue'}`}>
                            {note.attachment.extension}
                          </span>
                          <span className="text-2xs text-ink-muted flex-shrink-0 hidden sm:inline">
                            {formatFileSize(note.attachment.size)}
                          </span>
                        </div>
                        <div className="flex flex-shrink-0 items-center gap-1">
                          <button
                            onClick={() => handleViewAttachment(note.attachment)}
                            disabled={busyDocId === `${note.attachment._id}-view`}
                            title={note.attachment.extension === 'pdf' ? 'View PDF' : 'Open DOCX'}
                            className="btn-icon text-ink-secondary transition-all duration-200 hover:-translate-y-0.5 hover:bg-pg-surface hover:text-accent"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDownloadAttachment(note.attachment)}
                            disabled={busyDocId === `${note.attachment._id}-download`}
                            title="Download attachment"
                            className="btn-icon text-ink-secondary transition-all duration-200 hover:-translate-y-0.5 hover:bg-pg-surface hover:text-accent"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Assessments */}
          <div className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden h-fit">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 border-b border-ui-border">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-ink-secondary" />
                <h2 className="text-sm font-semibold text-ink">Assessments ({finalAssessments.length})</h2>
              </div>
              <button onClick={() => setAssessmentEditor({ open: true, assessment: null, lecture: null })} className="btn-secondary btn-sm">
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
            {assessments.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-sm text-ink-secondary">No final assessment yet</p>
                <p className="text-xs text-ink-muted mt-1">Add the final assessment. It always appears after all videos.</p>
              </div>
            ) : (
              <div className="divide-y divide-ui-border">
                {finalAssessments.map((assessment) => (
                  <div key={assessment._id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 hover:bg-pg-canvas">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{assessment.title}</p>
                      <p className="text-2xs text-ink-muted mt-0.5">
                        Final assessment · {assessment.questionCount} question{assessment.questionCount === 1 ? '' : 's'} · pass {assessment.passingScore}%
                      </p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button onClick={() => setAssessmentEditor({ open: true, assessment, lecture: null })} title="Edit assessment" className="btn-icon text-ink-secondary"><Edit2 className="w-3.5 h-3.5" /></button>
                      <button onClick={() => handleDeleteAssessment(assessment)} title="Delete assessment" className="btn-icon text-st-danger hover:bg-st-danger-b"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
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
              value={videoForm.title} onChange={e => setVideoForm(p => ({ ...p, title: e.target.value }))} />
          </div>
          <div className="field-group">
            <label className="field-label">YouTube URL *</label>
            <input className="field" placeholder="https://www.youtube.com/watch?v=…"
              value={videoForm.youtubeUrl} onChange={e => setVideoForm(p => ({ ...p, youtubeUrl: e.target.value }))} />
          </div>
          <div className="field-group">
            <label className="field-label">Description</label>
            <textarea className="field resize-none h-20" placeholder="Short description…"
              value={videoForm.description} onChange={e => setVideoForm(p => ({ ...p, description: e.target.value }))} />
          </div>
          <label className="flex items-center gap-2 text-sm text-ink-secondary">
            <input type="checkbox" className="accent-accent"
              checked={videoForm.withQuiz}
              onChange={e => setVideoForm(p => ({ ...p, withQuiz: e.target.checked }))} />
            Add a quiz for this video
          </label>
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
              <input className="field" value={editForm.title} onChange={e => setEditForm(p => ({ ...p, title: e.target.value }))} />
            </div>
            <div className="field-group">
              <label className="field-label">Description</label>
              <textarea className="field resize-none h-20" value={editForm.description}
                onChange={e => setEditForm(p => ({ ...p, description: e.target.value }))} />
            </div>
            <div className="field-group">
              <label className="field-label">Order</label>
              <input type="number" className="field w-24" value={editForm.order}
                onChange={e => setEditForm(p => ({ ...p, order: parseInt(e.target.value) }))} />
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

      {/* Add / Edit Note Modal (with optional PDF/DOCX Attachment up to 50 MB) */}
      <Modal open={noteEditor.open} onClose={closeNoteModal} title={noteEditor.note ? 'Edit Note' : 'Add Note'}>
        <div className="space-y-4">
          <label className="field-group">
            <span className="field-label">Note title *</span>
            <input
              className="field"
              placeholder="e.g. Quick reference: React Hooks"
              value={noteForm.title}
              disabled={savingNote}
              onChange={(event) => setNoteForm((prev) => ({ ...prev, title: event.target.value }))}
            />
          </label>
          <label className="field-group">
            <span className="field-label">Note content *</span>
            <textarea
              className="field resize-none h-40"
              placeholder="Write the note for your learners…"
              value={noteForm.content}
              disabled={savingNote}
              onChange={(event) => setNoteForm((prev) => ({ ...prev, content: event.target.value }))}
            />
          </label>

          {/* Optional Attach Document field */}
          <div className="field-group">
            <span className="field-label">Attach file (optional · PDF or DOCX, max 50 MB)</span>
            <input
              ref={noteFileInputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              disabled={savingNote}
              onChange={(event) => handleNoteFileSelect(event.target.files?.[0])}
            />

            {noteFile ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ui-border bg-pg-canvas px-3 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Paperclip className="w-4 h-4 text-accent flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink truncate">{noteFile.name}</p>
                    <p className="text-2xs text-ink-muted">
                      {noteFile.name.split('.').pop()?.toUpperCase()} · {formatFileSize(noteFile.size)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={() => noteFileInputRef.current?.click()}
                    className="btn-secondary btn-sm"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={handleRemoveSelectedFile}
                    title="Remove attachment"
                    className="btn-icon text-st-danger hover:bg-st-danger-b"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : existingAttachment ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ui-border bg-pg-canvas px-3 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Paperclip className="w-4 h-4 text-ink-secondary flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink truncate">{existingAttachment.originalName}</p>
                    <p className="text-2xs text-ink-muted">
                      {existingAttachment.extension.toUpperCase()} · {formatFileSize(existingAttachment.size)} · Current attachment
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={() => noteFileInputRef.current?.click()}
                    className="btn-secondary btn-sm"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={() => setRemoveExistingAttachment(true)}
                    title="Remove attachment"
                    className="btn-icon text-st-danger hover:bg-st-danger-b"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={savingNote}
                onClick={() => noteFileInputRef.current?.click()}
                className="w-full rounded-lg border border-dashed border-ui-border-strong bg-pg-canvas px-4 py-3 text-left hover:border-accent/60 transition-colors flex items-center gap-3"
              >
                <Upload className="w-4 h-4 text-ink-muted flex-shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink">Choose a PDF or DOCX file</p>
                  <p className="text-2xs text-ink-muted">Attach PDF or DOCX study guides, syllabus, or reference materials (max 50 MB).</p>
                </div>
              </button>
            )}

            {noteFileError && (
              <p className="text-xs text-st-danger flex items-center gap-1 mt-1.5">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" /> {noteFileError}
              </p>
            )}
          </div>

          {savingNote && noteFile && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-ink-secondary">
                <span>Uploading attachment…</span>
                <span>{noteUploadProgress}%</span>
              </div>
              <div className="w-full h-2 bg-pg-canvas border border-ui-border rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent transition-all duration-150"
                  style={{ width: `${noteUploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <button onClick={handleSaveNote} disabled={savingNote} className="btn-primary flex-1">
              {savingNote
                ? (noteFile ? `Uploading ${noteUploadProgress}%…` : 'Saving…')
                : (noteEditor.note ? 'Save note' : 'Add note')}
            </button>
            <button onClick={closeNoteModal} disabled={savingNote} className="btn-secondary">Cancel</button>
          </div>
        </div>
      </Modal>

      {/* PDF Attachment Preview Modal */}
      <Modal
        open={!!previewDoc}
        onClose={closePreview}
        title={previewDoc?.attachment?.originalName || 'Attachment Preview'}
        size="xl"
      >
        {previewDoc && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
              <span>{previewDoc.attachment.extension.toUpperCase()} · {formatFileSize(previewDoc.attachment.size)}</span>
              <div className="flex items-center gap-2">
                <a href={previewDoc.url} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm">
                  <ExternalLink className="w-3.5 h-3.5" /> Open in tab
                </a>
                <button onClick={() => handleDownloadAttachment(previewDoc.attachment)} className="btn-primary btn-sm">
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
              </div>
            </div>
            <iframe
              src={previewDoc.url}
              title={previewDoc.attachment.originalName}
              className="w-full h-[65vh] border border-ui-border rounded-lg bg-pg-canvas"
            />
          </div>
        )}
      </Modal>

      <Modal open={!!viewingVideo} onClose={() => setViewingVideo(null)} title={`Students who viewed ${viewingVideo?.title || ''}`}>
        {viewsLoading ? <div className="py-8 flex justify-center"><LoadingSpinner /></div> : viewsError ? <p className="py-8 text-center text-sm text-st-danger">{viewsError}</p> : viewRows.length === 0 ? <p className="py-8 text-center text-sm text-ink-muted">No students have viewed this video yet.</p> : <div className="divide-y divide-ui-border max-h-80 overflow-y-auto">{viewRows.map(row => <div key={row.learner._id} className="py-3 flex items-center justify-between gap-3"><div><p className="text-sm font-medium text-ink">{row.learner.name}</p><p className="text-xs text-ink-muted">{row.learner.email}</p></div><div className="text-right text-xs text-ink-muted"><p>{row.views} view{row.views === 1 ? '' : 's'}</p><p>{new Date(row.lastViewedAt).toLocaleString()}</p></div></div>)}</div>}
      </Modal>

      <AssessmentEditor
        open={assessmentEditor.open}
        courseId={courseId}
        assessment={assessmentEditor.assessment}
        lecture={assessmentEditor.lecture}
        onClose={() => setAssessmentEditor({ open: false, assessment: null, lecture: null })}
        onSaved={refreshContent}
      />
    </div>
  );
}
