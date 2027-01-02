import { useEffect, useRef, useState } from 'react';
import { Navigate, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { courseService } from '../../api/courseService';
import { useAuth } from '../../context/AuthContext';
import VideoPlayer from '../../components/common/VideoPlayer';
import AssessmentPanel from '../../components/common/AssessmentPanel';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import VideoPublisher from '../../components/common/VideoPublisher';
import { CheckCircle, Circle, ChevronLeft, ChevronRight, ArrowLeft, PanelRight, ClipboardList, Lock, FileText, File, Paperclip } from 'lucide-react';
import toast from 'react-hot-toast';
import { videoService } from '../../api/videoService';
import { assessmentService } from '../../api/assessmentService';
import { noteService } from '../../api/noteService';
import CourseNotesButton, { NoteAttachment } from '../../components/common/CourseNotesButton';

export default function LearningPage() {
  const { courseId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isEnrolled, enrollmentsLoading, isVideoCompleted, markVideoComplete, isAssessmentCompleted, getCourseProgress } = useAuth();

  const [course, setCourse] = useState(null);
  const [videos, setVideos] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [notes, setNotes] = useState([]);
  const [selection, setSelection] = useState({ type: 'video', id: null });
  const [loading, setLoading] = useState(true);
  const [playlistOpen, setPlaylistOpen] = useState(() => window.matchMedia('(min-width: 768px)').matches);
  const player = useRef(null);

  useEffect(() => {
    const wide = window.matchMedia('(min-width: 768px)');
    const changeLayout = () => setPlaylistOpen(wide.matches);
    wide.addEventListener('change', changeLayout);
    return () => wide.removeEventListener('change', changeLayout);
  }, []);

  const showContent = () => {
    player.current?.scrollTo(0, 0);
    if (!window.matchMedia('(min-width: 768px)').matches) setPlaylistOpen(false);
  };
  const [loadError, setLoadError] = useState('');

  const isLearner = user?.role === 'learner';
  const enrolled = isEnrolled(courseId);
  const currentVideo = selection.type === 'video' ? videos.find((v) => v._id === selection.id) || null : null;
  const currentAssessment = selection.type === 'assessment' ? assessments.find((a) => a._id === selection.id) || null : null;
  const currentNote = selection.type === 'note' ? notes.find((n) => n._id === selection.id) || null : null;
  const videoLocked = (video) => Boolean(isLearner && video?.locked);
  const assessmentFor = (videoId) => assessments.find((a) => a.videoId === videoId) || null;
  const standaloneAssessments = assessments.filter((a) => !a.videoId);

  const assessmentLocked = (assessment) => {
    if (!isLearner || !assessment?.videoId) return false;
    const video = videos.find((v) => v._id === assessment.videoId);
    return Boolean(video?.assessmentLocked || video?.locked);
  };

  useEffect(() => {
    Promise.all([
      courseService.getById(courseId),
      videoService.getByCourse(courseId),
      assessmentService.getByCourse(courseId).catch(() => []),
      noteService.getByCourse(courseId).catch(() => []),
    ])
      .then(([c, v, a, n]) => {
        setCourse(c); setVideos(v); setAssessments(a); setNotes(n);
        const requestedAssessment = searchParams.get('assessment');
        // Older links to attachments open the note that owns the file.
        const attachmentId = searchParams.get('document');
        const requestedNote = searchParams.get('note') || (attachmentId && n.find(note => note.attachment?._id === attachmentId)?._id);
        const requestedVideo = searchParams.get('video');
        if (requestedAssessment && a.some((row) => row._id === requestedAssessment)) {
          setSelection({ type: 'assessment', id: requestedAssessment });
        } else if (requestedNote && n.some((row) => row._id === requestedNote)) {
          setSelection({ type: 'note', id: requestedNote });
        } else {
          const found = v.find(x => x._id === requestedVideo) || v.find(x => !x.locked) || v[0] || null;
          setSelection({ type: 'video', id: found?._id || null });
          if (searchParams.get('view') === 'assessment' && found) {
            const linked = a.find((row) => row.videoId === found._id);
            if (linked) setSelection({ type: 'assessment', id: linked._id });
          }
        }
      })
      .catch((err) => { setLoadError(err.response?.data?.message || 'Failed to load course content'); toast.error('Failed to load'); })
      .finally(() => setLoading(false));
  }, [courseId]);

  const viewedVideoId = isLearner && enrolled && currentVideo && !currentVideo.locked ? currentVideo._id : null;
  useEffect(() => {
    if (viewedVideoId) videoService.recordView(viewedVideoId).catch(() => {});
  }, [viewedVideoId]);

  const refreshVideos = async () => {
    const fresh = await videoService.getByCourse(courseId);
    setVideos(fresh);
    return fresh;
  };

  const selectVideo = (v) => {
    if (videoLocked(v)) return;
    setSelection({ type: 'video', id: v._id });
    showContent();
    setSearchParams({ video: v._id });
  };

  const selectAssessment = (assessment) => {
    if (!assessment || assessmentLocked(assessment)) return;
    setSelection({ type: 'assessment', id: assessment._id });
    showContent();
    setSearchParams(assessment.videoId ? { video: assessment.videoId, view: 'assessment' } : { assessment: assessment._id });
  };

  const selectNote = (note) => {
    setSelection({ type: 'note', id: note._id });
    showContent();
    setSearchParams({ note: note._id });
  };

  const handleComplete = async () => {
    if (!currentVideo || videoLocked(currentVideo)) return;
    try {
      await markVideoComplete(courseId, currentVideo._id);
      const fresh = await refreshVideos();
      const idx = fresh.findIndex(v => v._id === currentVideo._id);
      const linked = assessmentFor(currentVideo._id);
      if (linked) {
        toast.success('Video complete — quiz unlocked');
        selectAssessment(linked);
      } else {
        toast.success('Lecture complete');
        const next = fresh[idx + 1];
        if (next && !next.locked) selectVideo(next);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Could not save lesson progress');
    }
  };

  const handleAssessmentPassed = async () => {
    const fresh = await refreshVideos();
    const idx = fresh.findIndex(v => v._id === currentVideoIdForAssessment);
    const next = idx >= 0 ? fresh[idx + 1] : null;
    if (next && !next.locked) toast.success('Quiz passed — next lecture unlocked');
  };

  const currentVideoIdForAssessment = currentAssessment?.videoId || null;
  const currentIdx = selection.type === 'video' ? videos.findIndex(v => v._id === selection.id) : -1;
  const progress = getCourseProgress(courseId, videos.length, assessments.length);
  const doneVideos = videos.filter(v => isVideoCompleted(courseId, v._id)).length;
  const doneAssessments = assessments.filter(a => isAssessmentCompleted(courseId, a._id)).length;
  const doneCount = doneVideos + doneAssessments;
  const totalActivities = videos.length + assessments.length;
  const nextLecture = currentIdx >= 0 ? videos[currentIdx + 1] : null;

  if (loading || enrollmentsLoading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;
  if (isLearner && !enrolled) return <Navigate to={`/courses/${courseId}`} replace />;
  if (loadError || !course) return <div className="page-chrome py-16 text-center text-sm text-st-danger">{loadError || 'Course not found'}</div>;

  const lockedNotice = currentVideo && (
    <div className="bg-pg-surface border border-ui-border rounded-lg p-10 text-center">
      <Lock className="w-6 h-6 mx-auto text-ink-muted" />
      <p className="text-sm font-semibold text-ink mt-3">This lecture is locked</p>
      <p className="text-xs text-ink-muted mt-1 max-w-sm mx-auto">
        Finish the previous lecture, including its quiz, to unlock this one.
      </p>
      <button
        onClick={() => {
          const previous = [...videos].slice(0, currentIdx).reverse().find(v => !v.locked);
          if (previous) selectVideo(previous);
        }}
        className="btn-secondary btn-sm mt-4"
      >
        Go to the last unlocked lecture
      </button>
    </div>
  );

  const assessmentLockedNotice = (
    <div className="bg-pg-surface border border-ui-border rounded-lg p-10 text-center">
      <Lock className="w-6 h-6 mx-auto text-ink-muted" />
      <p className="text-sm font-semibold text-ink mt-3">Quiz locked</p>
      <p className="text-xs text-ink-muted mt-1 max-w-sm mx-auto">
        Watch this lecture and mark it complete to open its quiz.
      </p>
      {currentAssessment?.videoId && (
        <button onClick={() => {
          const video = videos.find((v) => v._id === currentAssessment.videoId);
          if (video) selectVideo(video);
        }} className="btn-secondary btn-sm mt-4">
          Go to the video
        </button>
      )}
    </div>
  );

  const renderContent = () => {
    if (selection.type === 'assessment' && currentAssessment) {
      return assessmentLocked(currentAssessment)
        ? assessmentLockedNotice
        : <AssessmentPanel courseId={courseId} assessmentId={currentAssessment._id} onAssessmentPassed={handleAssessmentPassed} />;
    }
    if (selection.type === 'note' && currentNote) {
      return (
        <div className="group relative overflow-hidden rounded-2xl border border-ui-border bg-pg-surface shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-accent/30 hover:shadow-xl">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-accent via-sky-400 to-emerald-400" />
          <div className="p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-accent/15 bg-accent-light px-3 py-1.5 text-2xs font-semibold uppercase tracking-wider text-accent">
                <FileText className="h-3.5 w-3.5" /> Course note
              </div>
              {currentNote.attachment && <span className="inline-flex items-center gap-1.5 rounded-full bg-pg-canvas px-3 py-1.5 text-2xs font-medium text-ink-secondary"><File className="h-3.5 w-3.5" /> Resource attached</span>}
            </div>
            <h2 className="mt-4 text-xl font-semibold tracking-tight text-ink sm:text-2xl">{currentNote.title}</h2>
            <VideoPublisher addedBy={currentNote.addedBy} className="mt-2 text-xs text-ink-muted" />
            <div className="mt-5 rounded-xl border border-ui-border/70 bg-pg-canvas/70 p-4 text-sm leading-7 text-ink-secondary whitespace-pre-wrap sm:p-5">{currentNote.content}</div>
            {currentNote.attachment && <NoteAttachment key={currentNote.attachment._id} file={currentNote.attachment} />}
          </div>
        </div>
      );
    }
    if (currentVideo) {
      if (videoLocked(currentVideo)) return lockedNotice;
      const linked = assessmentFor(currentVideo._id);
      return (
        <>
          <VideoPlayer youtubeId={currentVideo.youtubeId} title={currentVideo.title} />

          <div className="bg-pg-surface border border-ui-border rounded-lg p-4">
            <h2 className="text-base font-semibold text-ink">{currentVideo.title}</h2>
            {currentVideo.subtitle && <p className="text-xs text-ink-muted mt-0.5">{currentVideo.subtitle}</p>}
            <VideoPublisher addedBy={currentVideo.addedBy} className="text-xs text-ink-muted mt-1" />
            {currentVideo.description && (
              <p className="text-sm text-ink-secondary mt-1">{currentVideo.description}</p>
            )}
            {linked && (
              <button onClick={() => selectAssessment(linked)}
                disabled={assessmentLocked(linked)}
                className="mt-3 flex items-center gap-1.5 text-xs font-medium text-accent hover:underline disabled:text-ink-muted disabled:no-underline disabled:cursor-not-allowed">
                {assessmentLocked(linked)
                  ? <><Lock className="w-3.5 h-3.5" /> Quiz unlocks when you mark this video complete</>
                  : <><ClipboardList className="w-3.5 h-3.5" /> Open quiz</>}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button onClick={() => currentIdx > 0 && selectVideo(videos[currentIdx - 1])}
              disabled={currentIdx === 0}
              className="btn-secondary btn-sm flex items-center gap-1.5 disabled:opacity-40">
              <ChevronLeft className="w-4 h-4" /> Previous
            </button>

            {isLearner && <button onClick={handleComplete}
              className={`btn-sm order-first w-full justify-center sm:order-none sm:w-auto flex items-center gap-1.5 font-semibold rounded px-5 py-2 transition-all ${
                isVideoCompleted(courseId, currentVideo._id)
                  ? 'bg-st-success-b text-st-success border border-st-success/20'
                  : 'btn-primary'
              }`}>
              <CheckCircle className="w-4 h-4" />
              {isVideoCompleted(courseId, currentVideo._id)
                ? (linked ? 'Go to assessment' : 'Completed ✓')
                : 'Mark Complete & Next'}
            </button>}

            <button onClick={() => nextLecture && selectVideo(nextLecture)}
              disabled={!nextLecture || videoLocked(nextLecture)}
              className="btn-secondary btn-sm flex items-center gap-1.5 disabled:opacity-40">
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </>
      );
    }
    if (!videos.length && !assessments.length && !notes.length) {
      return <div className="text-center py-20 text-ink-muted text-sm">No content in this course yet.</div>;
    }
    return <div className="text-center py-20 text-ink-muted text-sm">Select an item from the sidebar to start.</div>;
  };

  return (
    /* Full-viewport layout — override page-chrome padding */
    <div className="flex h-[calc(100dvh-56px)] flex-col">

      {/* Top bar */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 bg-pg-surface border-b border-ui-border flex-shrink-0">
        <button onClick={() => navigate(`/courses/${courseId}`)} aria-label="Back to course"
          className="flex min-w-0 items-center gap-1.5 text-sm text-ink-secondary hover:text-ink">
          <ArrowLeft className="w-4 h-4" />
          <span className="truncate max-w-xs font-medium">{course?.title}</span>
        </button>

        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          {notes.length > 0 && (
            <div><CourseNotesButton courseId={courseId} /></div>
          )}
          <div className="hidden sm:flex items-center gap-2">
            <div className="w-24 bg-pg-canvas border border-ui-border rounded-full h-1.5">
              <div className="h-1.5 bg-accent rounded-full transition-all" style={{ width:`${progress}%` }} />
            </div>
            <span className="text-xs text-ink-muted">{doneCount}/{totalActivities}</span>
          </div>
          <button onClick={() => setPlaylistOpen(v => !v)} aria-label="Toggle lectures" aria-expanded={playlistOpen} className="btn-icon">
            <PanelRight className="w-4 h-4" /><span className="ml-1 text-xs md:hidden">Lectures</span>
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Player area */}
        <div ref={player} className="min-w-0 flex-1 overflow-y-auto bg-pg-canvas">
          <div className="max-w-4xl mx-auto px-4 py-6 space-y-4">
            {renderContent()}
          </div>
        </div>

        {/* Lecture folders sidebar */}
        {playlistOpen && (
          <div className="order-first max-h-[45dvh] w-full shrink-0 overflow-y-auto overscroll-contain border-b border-ui-border bg-pg-surface md:order-last md:max-h-none md:w-72 md:border-b-0 md:border-l">
            <div className="px-4 py-3 border-b border-ui-border">
              <p className="text-xs font-semibold text-ink">Lectures</p>
              <p className="text-2xs text-ink-muted mt-0.5">{doneCount} of {totalActivities} activities done</p>
            </div>
            <div>
              {videos.map((v, index) => {
                const videoDone = isVideoCompleted(courseId, v._id);
                const linked = assessmentFor(v._id);
                const assessmentDone = linked && isAssessmentCompleted(courseId, linked._id);
                const locked = videoLocked(v);
                const linkedOpen = linked && !assessmentLocked(linked);
                const activeVideo = selection.type === 'video' && v._id === selection.id;
                const activeAssessment = selection.type === 'assessment' && linked && linked._id === selection.id;
                return (
                  <div key={v._id} className={`border-b border-ui-border last:border-b-0 ${locked ? 'opacity-60' : ''}`}>
                    <button onClick={() => selectVideo(v)}
                      disabled={locked}
                      title={locked ? 'Finish the previous lecture to unlock' : v.title}
                      className={`playlist-item ${activeVideo || activeAssessment ? 'active' : ''} ${locked ? 'cursor-not-allowed' : ''}`}>
                      <div className="flex-shrink-0 mt-0.5">
                        {locked
                          ? <Lock className="w-3.5 h-3.5 text-ink-muted" />
                          : videoDone
                            ? <CheckCircle className="w-3.5 h-3.5 text-st-success" />
                            : <Circle className={`w-3.5 h-3.5 ${activeVideo || activeAssessment ? 'text-accent' : 'text-ui-border-strong'}`} />}
                      </div>
                      <div className="min-w-0">
                        <p className={`text-xs font-medium truncate ${activeVideo || activeAssessment ? 'text-accent' : 'text-ink'}`}>
                          <span className="text-ink-muted mr-1">{index + 1}.</span>{v.title}
                        </p>
                        {v.duration && <p className="text-2xs text-ink-muted mt-0.5">{v.duration}</p>}
                      </div>
                    </button>
                    {linked && (
                      <div className="pl-9 pr-2 pb-2">
                        <button onClick={() => selectAssessment(linked)}
                          disabled={!linkedOpen}
                          title={linkedOpen ? 'Open quiz' : 'Mark the video complete to unlock'}
                          className={`flex w-full items-center gap-2 rounded px-2 py-1 text-2xs text-left transition-colors disabled:cursor-not-allowed ${
                            activeAssessment ? 'bg-accent-light text-accent font-medium' : 'text-ink-secondary hover:bg-pg-canvas'
                          } ${linkedOpen ? '' : 'opacity-70'}`}>
                          {!linkedOpen
                            ? <Lock className="w-3 h-3 flex-shrink-0" />
                            : assessmentDone
                              ? <CheckCircle className="w-3 h-3 text-st-success flex-shrink-0" />
                              : <ClipboardList className="w-3 h-3 flex-shrink-0 opacity-60" />}
                          <span className="truncate">Quiz{linkedOpen ? '' : ' · locked'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {notes.length > 0 && (
                <div className="border-t border-ui-border bg-gradient-to-b from-pg-canvas/70 to-transparent px-2 pb-2">
                  <div className="flex items-center justify-between px-2 pb-2 pt-4">
                    <p className="text-2xs font-semibold uppercase tracking-wider text-ink-muted">Notes</p>
                    <span className="rounded-full bg-accent-light px-2 py-0.5 text-2xs font-semibold text-accent">{notes.length}</span>
                  </div>
                  {notes.map((note) => {
                    const active = selection.type === 'note' && selection.id === note._id;
                    return (
                      <button key={note._id} onClick={() => selectNote(note)}
                        className={`group flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs transition-all duration-200 hover:translate-x-0.5 ${
                          active ? 'border-accent/20 bg-accent-light font-semibold text-accent shadow-sm' : 'border-transparent text-ink-secondary hover:border-ui-border hover:bg-pg-surface hover:text-ink'
                        }`}>
                        <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg transition-colors ${active ? 'bg-pg-surface/70' : 'bg-pg-surface text-ink-muted group-hover:text-accent'}`}><FileText className="h-3.5 w-3.5" /></span>
                        <span className="min-w-0 flex-1 truncate font-medium">{note.title}</span>
                        {note.attachment && <Paperclip className="h-3 w-3 flex-shrink-0 text-ink-muted" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {standaloneAssessments.length > 0 && (
                <div className="border-t border-ui-border">
                  <p className="px-4 pt-3 pb-1 text-2xs font-semibold uppercase tracking-wide text-ink-muted">Assessments</p>
                  {standaloneAssessments.map((assessment) => {
                    const active = selection.type === 'assessment' && selection.id === assessment._id;
                    const done = isAssessmentCompleted(courseId, assessment._id);
                    return (
                      <button key={assessment._id} onClick={() => selectAssessment(assessment)}
                        className={`flex w-full items-center gap-2 px-4 py-2 text-xs text-left transition-colors ${
                          active ? 'bg-accent-light text-accent font-medium' : 'text-ink-secondary hover:bg-pg-canvas'
                        }`}>
                        {done
                          ? <CheckCircle className="w-3.5 h-3.5 text-st-success flex-shrink-0" />
                          : <ClipboardList className="w-3.5 h-3.5 flex-shrink-0 opacity-70" />}
                        <span className="truncate">{assessment.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
