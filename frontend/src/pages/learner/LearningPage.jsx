import { useEffect, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { courseService } from '../../api/courseService';
import { useAuth } from '../../context/AuthContext';
import VideoPlayer from '../../components/common/VideoPlayer';
import AssessmentPanel from '../../components/common/AssessmentPanel';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import VideoPublisher from '../../components/common/VideoPublisher';
import { CheckCircle, Circle, ChevronLeft, ChevronRight, ArrowLeft, PanelRight, PlayCircle, ClipboardList, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { videoService } from '../../api/videoService';

export default function LearningPage() {
  const { courseId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isEnrolled, isVideoCompleted, markVideoComplete, isAssessmentCompleted, getCourseProgress } = useAuth();

  const [course, setCourse] = useState(null);
  const [videos, setVideos] = useState([]);
  const [currentVideoId, setCurrentVideoId] = useState(null);
  const [view, setView] = useState('video');
  const [loading, setLoading] = useState(true);
  const [playlistOpen, setPlaylistOpen] = useState(true);
  const [loadError, setLoadError] = useState('');

  const isLearner = user?.role === 'learner';
  const currentVideo = videos.find((v) => v._id === currentVideoId) || null;
  const videoLocked = (video) => Boolean(isLearner && video?.locked);
  const assessmentLocked = (video) => Boolean(isLearner && video?.assessmentLocked);

  useEffect(() => {
    Promise.all([courseService.getById(courseId), videoService.getByCourse(courseId)])
      .then(([c, v]) => {
        setCourse(c); setVideos(v);
        const requested = searchParams.get('video');
        const found = v.find(x => x._id === requested)
          || v.find(x => !x.locked)
          || v[0]
          || null;
        setCurrentVideoId(found?._id || null);
        setView(searchParams.get('view') === 'assessment' && found?.hasAssessment ? 'assessment' : 'video');
      })
      .catch((err) => { setLoadError(err.response?.data?.message || 'Failed to load course videos'); toast.error('Failed to load'); })
      .finally(() => setLoading(false));
  }, [courseId]);

  useEffect(() => {
    if (!loading && user?.role === 'learner' && !isEnrolled(courseId)) navigate(`/courses/${courseId}`, { replace: true });
  }, [loading, courseId, user?.role]);

  useEffect(() => {
    if (user?.role === 'learner' && currentVideo && view === 'video' && !videoLocked(currentVideo)) {
      videoService.recordView(currentVideo._id).catch(() => {});
    }
  }, [currentVideo?._id, user?.role, view]);

  const refreshVideos = async () => {
    const fresh = await videoService.getByCourse(courseId);
    setVideos(fresh);
    return fresh;
  };

  const selectVideo = (v) => {
    if (videoLocked(v)) return;
    setCurrentVideoId(v._id); setView('video');
    setSearchParams({ video: v._id });
  };

  const selectAssessment = (v) => {
    if (videoLocked(v) || assessmentLocked(v)) return;
    setCurrentVideoId(v._id); setView('assessment');
    setSearchParams({ video: v._id, view: 'assessment' });
  };

  const handleComplete = async () => {
    if (!currentVideo || videoLocked(currentVideo)) return;
    try {
      await markVideoComplete(courseId, currentVideo._id);
      const fresh = await refreshVideos();
      const idx = fresh.findIndex(v => v._id === currentVideo._id);
      const updated = fresh[idx];
      if (updated?.hasAssessment) {
        toast.success('Video complete — assessment unlocked');
        setView('assessment');
        setSearchParams({ video: updated._id, view: 'assessment' });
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
    const idx = fresh.findIndex(v => v._id === currentVideoId);
    const next = fresh[idx + 1];
    if (next && !next.locked) toast.success('Assessment passed — next lecture unlocked');
  };

  const currentIdx = videos.findIndex(v => v._id === currentVideoId);
  const assessmentCount = videos.filter(v => v.hasAssessment).length;
  const progress = getCourseProgress(courseId, videos.length, assessmentCount);
  const doneVideos = videos.filter(v => isVideoCompleted(courseId, v._id)).length;
  const doneAssessments = videos.filter(v => v.hasAssessment && isAssessmentCompleted(courseId, v._id)).length;
  const doneCount = doneVideos + doneAssessments;
  const totalActivities = videos.length + assessmentCount;
  const nextLecture = currentIdx >= 0 ? videos[currentIdx + 1] : null;

  if (loading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;
  if (loadError || !course) return <div className="page-chrome py-16 text-center text-sm text-st-danger">{loadError || 'Course not found'}</div>;

  const lockedNotice = currentVideo && (
    <div className="bg-pg-surface border border-ui-border rounded-lg p-10 text-center">
      <Lock className="w-6 h-6 mx-auto text-ink-muted" />
      <p className="text-sm font-semibold text-ink mt-3">This lecture is locked</p>
      <p className="text-xs text-ink-muted mt-1 max-w-sm mx-auto">
        Finish the previous lecture, including its assessment, to unlock this one.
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

  const assessmentLockedNotice = currentVideo && (
    <div className="bg-pg-surface border border-ui-border rounded-lg p-10 text-center">
      <Lock className="w-6 h-6 mx-auto text-ink-muted" />
      <p className="text-sm font-semibold text-ink mt-3">Assessment locked</p>
      <p className="text-xs text-ink-muted mt-1 max-w-sm mx-auto">
        Watch this lecture and mark it complete to open its assessment.
      </p>
      <button onClick={() => selectVideo(currentVideo)} className="btn-secondary btn-sm mt-4">
        Go to the video
      </button>
    </div>
  );

  return (
    /* Full-viewport layout — override page-chrome padding */
    <div className="flex flex-col" style={{ height: 'calc(100vh - 56px)' }}>

      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-pg-surface border-b border-ui-border flex-shrink-0">
        <button onClick={() => navigate(`/courses/${courseId}`)}
          className="flex items-center gap-1.5 text-sm text-ink-secondary hover:text-ink">
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:block truncate max-w-xs font-medium">{course?.title}</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2">
            <div className="w-24 bg-pg-canvas border border-ui-border rounded-full h-1.5">
              <div className="h-1.5 bg-accent rounded-full transition-all" style={{ width:`${progress}%` }} />
            </div>
            <span className="text-xs text-ink-muted">{doneCount}/{totalActivities}</span>
          </div>
          <button onClick={() => setPlaylistOpen(v => !v)} className="btn-icon">
            <PanelRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Player area */}
        <div className="flex-1 overflow-y-auto bg-pg-canvas">
          <div className="max-w-4xl mx-auto px-4 py-6 space-y-4">
            {currentVideo ? (
              videoLocked(currentVideo) ? lockedNotice
              : view === 'assessment' && currentVideo.hasAssessment ? (
                assessmentLocked(currentVideo)
                  ? assessmentLockedNotice
                  : <AssessmentPanel courseId={courseId} videoId={currentVideo._id} onAssessmentPassed={handleAssessmentPassed} />
              ) : (
                <>
                  <VideoPlayer youtubeId={currentVideo.youtubeId} title={currentVideo.title} />

                  <div className="bg-pg-surface border border-ui-border rounded-lg p-4">
                    <h2 className="text-base font-semibold text-ink">{currentVideo.title}</h2>
                    {currentVideo.subtitle && <p className="text-xs text-ink-muted mt-0.5">{currentVideo.subtitle}</p>}
                    <VideoPublisher addedBy={currentVideo.addedBy} className="text-xs text-ink-muted mt-1" />
                    {currentVideo.description && (
                      <p className="text-sm text-ink-secondary mt-1">{currentVideo.description}</p>
                    )}
                    {currentVideo.hasAssessment && (
                      <button onClick={() => selectAssessment(currentVideo)}
                        disabled={assessmentLocked(currentVideo)}
                        className="mt-3 flex items-center gap-1.5 text-xs font-medium text-accent hover:underline disabled:text-ink-muted disabled:no-underline disabled:cursor-not-allowed">
                        {assessmentLocked(currentVideo)
                          ? <><Lock className="w-3.5 h-3.5" /> Assessment unlocks when you mark this video complete</>
                          : <><ClipboardList className="w-3.5 h-3.5" /> Open assessment</>}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between">
                    <button onClick={() => currentIdx > 0 && selectVideo(videos[currentIdx - 1])}
                      disabled={currentIdx === 0}
                      className="btn-secondary btn-sm flex items-center gap-1.5 disabled:opacity-40">
                      <ChevronLeft className="w-4 h-4" /> Previous
                    </button>

                    {isLearner && <button onClick={handleComplete}
                      className={`btn-sm flex items-center gap-1.5 font-semibold rounded px-5 py-2 transition-all ${
                        isVideoCompleted(courseId, currentVideo._id)
                          ? 'bg-st-success-b text-st-success border border-st-success/20'
                          : 'btn-primary'
                      }`}>
                      <CheckCircle className="w-4 h-4" />
                      {isVideoCompleted(courseId, currentVideo._id)
                        ? (currentVideo.hasAssessment ? 'Go to assessment' : 'Completed ✓')
                        : 'Mark Complete & Next'}
                    </button>}

                    <button onClick={() => nextLecture && selectVideo(nextLecture)}
                      disabled={!nextLecture || videoLocked(nextLecture)}
                      className="btn-secondary btn-sm flex items-center gap-1.5 disabled:opacity-40">
                      Next <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )
            ) : (
              <div className="text-center py-20 text-ink-muted text-sm">No videos in this course.</div>
            )}
          </div>
        </div>

        {/* Lecture folders sidebar */}
        {playlistOpen && (
          <div className="w-72 flex-shrink-0 bg-pg-surface border-l border-ui-border overflow-y-auto">
            <div className="px-4 py-3 border-b border-ui-border">
              <p className="text-xs font-semibold text-ink">Lectures</p>
              <p className="text-2xs text-ink-muted mt-0.5">{doneCount} of {totalActivities} activities done</p>
            </div>
            <div>
              {videos.map((v, index) => {
                const videoDone = isVideoCompleted(courseId, v._id);
                const assessmentDone = v.hasAssessment && isAssessmentCompleted(courseId, v._id);
                const locked = videoLocked(v);
                const assessmentOpen = v.hasAssessment && !assessmentLocked(v);
                const activeVideo = view === 'video' && v._id === currentVideo?._id;
                const activeAssessment = view === 'assessment' && v._id === currentVideo?._id;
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
                    <div className="pl-9 pr-2 pb-2 space-y-0.5">
                      <button onClick={() => selectVideo(v)}
                        disabled={locked}
                        className={`flex w-full items-center gap-2 rounded px-2 py-1 text-2xs text-left transition-colors disabled:cursor-not-allowed ${
                          activeVideo ? 'bg-accent-light text-accent font-medium' : 'text-ink-secondary hover:bg-pg-canvas'
                        }`}>
                        {locked
                          ? <Lock className="w-3 h-3 flex-shrink-0" />
                          : videoDone
                            ? <CheckCircle className="w-3 h-3 text-st-success flex-shrink-0" />
                            : <PlayCircle className="w-3 h-3 flex-shrink-0 opacity-60" />}
                        <span className="truncate">Video{locked ? ' · locked' : ''}</span>
                      </button>
                      {v.hasAssessment ? (
                        <button onClick={() => selectAssessment(v)}
                          disabled={!assessmentOpen}
                          title={assessmentOpen ? 'Open assessment' : 'Mark the video complete to unlock'}
                          className={`flex w-full items-center gap-2 rounded px-2 py-1 text-2xs text-left transition-colors disabled:cursor-not-allowed ${
                            activeAssessment ? 'bg-accent-light text-accent font-medium' : 'text-ink-secondary hover:bg-pg-canvas'
                          } ${assessmentOpen ? '' : 'opacity-70'}`}>
                          {!assessmentOpen
                            ? <Lock className="w-3 h-3 flex-shrink-0" />
                            : assessmentDone
                              ? <CheckCircle className="w-3 h-3 text-st-success flex-shrink-0" />
                              : <ClipboardList className="w-3 h-3 flex-shrink-0 opacity-60" />}
                          <span className="truncate">Assessment{assessmentOpen ? '' : ' · locked'}</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
