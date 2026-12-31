import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { courseService } from '../../api/courseService';
import { videoService } from '../../api/videoService';
import { ratingService } from '../../api/ratingService';
import { useAuth } from '../../context/AuthContext';
import StarRating from '../../components/common/StarRating';
import ProgressBar from '../../components/common/ProgressBar';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import VideoPublisher from '../../components/common/VideoPublisher';
import Modal from '../../components/common/Modal';
import DocumentsPanel from '../../components/common/DocumentsPanel';
import toast from 'react-hot-toast';
import { BookOpen, Play, CheckCircle, Lock, Star, ClipboardList, FileText } from 'lucide-react';

export default function CourseDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isEnrolled, enroll, isVideoCompleted, getCourseProgress } = useAuth();
  const [course, setCourse] = useState(null);
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [ratingValue, setRatingValue] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [viewVideo, setViewVideo] = useState(null);
  const [viewRows, setViewRows] = useState([]);
  const [viewsLoading, setViewsLoading] = useState(false);
  const [viewsError, setViewsError] = useState('');
  const [myRating, setMyRating] = useState(null);
  const [allRatings, setAllRatings] = useState([]);
  const [ratingLoading, setRatingLoading] = useState(true);
  const [ratingError, setRatingError] = useState('');

  useEffect(() => {
    Promise.all([courseService.getById(id), videoService.getByCourse(id), ratingService.getByCourse(id).catch((error) => { setRatingError(error.response?.data?.message || 'Course ratings could not be loaded.'); return { ratings: [], myRating: null }; })])
      .then(([c, v, ratings]) => { setCourse(c); setVideos(v); setAllRatings(ratings.ratings || []); setMyRating(ratings.myRating || null); })
      .catch(() => toast.error('Course not found'))
      .finally(() => { setLoading(false); setRatingLoading(false); });
  }, [id]);

  const enrolled   = isEnrolled(id);
  const canPlay = enrolled || ['instructor', 'admin', 'superAdmin'].includes(user?.role);
  const assessmentCount = course?.assessmentCount ?? videos.filter(v => v.hasAssessment).length;
  const progress   = getCourseProgress(id, videos.length, assessmentCount);
  const avgRating  = allRatings.length ? (allRatings.reduce((s,r)=>s+r.rating,0)/allRatings.length).toFixed(1) : null;
  // Rating eligibility stays exactly as before: every lecture video completed.
  const canRate = user?.role === 'learner' && enrolled && videos.length > 0 && videos.every(v => isVideoCompleted(id, v._id));

  const handleEnroll = async () => {
    if (!user) { navigate('/login'); return; }
    try { await enroll(id); toast.success('Enrolled! Start learning now.'); }
    catch (err) { toast.error(err.response?.data?.message || 'Could not enroll in this course'); }
  };

  const handleRating = async () => {
    if (!ratingValue) { toast.error('Select a rating'); return; }
    try {
      const saved = await ratingService.submit(id, { rating: ratingValue, review: reviewText });
      setMyRating(saved);
      try {
        const latest = await ratingService.getByCourse(id);
        setAllRatings(latest.ratings || []);
        setRatingError('');
      } catch { /* The submitted rating is saved; keep the current reviews if refresh fails. */ }
      setRatingOpen(false); toast.success('Rating submitted');
    } catch (err) { toast.error(err.response?.data?.message || 'Could not submit rating'); }
  };

  const showViews = async (video) => {
    setViewVideo(video); setViewsLoading(true); setViewsError(''); setViewRows([]);
    try { setViewRows(await videoService.getViews(video._id)); }
    catch (err) { setViewsError(err.response?.data?.message || 'Failed to load student views'); }
    finally { setViewsLoading(false); }
  };

  if (loading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;
  if (!course)  return <div className="page-chrome text-ink-muted text-sm py-16 text-center">Course not found.</div>;

  return (
    <div className="page-chrome animate-fade-in">
      {/* Course header */}
      <div className="bg-pg-surface border border-ui-border rounded-lg p-6 mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            {course.category && <span className="badge badge-blue mb-2">{course.category}</span>}
            <h1 className="text-2xl font-bold text-ink mt-2 leading-snug">{course.title}</h1>
            {course.description && (
              <p className="text-sm text-ink-secondary mt-2 leading-relaxed max-w-2xl">{course.description}</p>
            )}
            <div className="flex flex-wrap items-center gap-4 mt-4 text-sm text-ink-secondary">
              <span className="flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5" /> {videos.length} video{videos.length!==1?'s':''}
              </span>
              {assessmentCount > 0 && (
                <span className="flex items-center gap-1.5">
                  <ClipboardList className="w-3.5 h-3.5" /> {assessmentCount} assessment{assessmentCount!==1?'s':''}
                </span>
              )}
              {course.documentCount > 0 && (
                <span className="flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" /> {course.documentCount} document{course.documentCount!==1?'s':''}
                </span>
              )}
              {avgRating && (
                <span className="flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                  {avgRating} ({allRatings.length} review{allRatings.length!==1?'s':''})
                </span>
              )}
            </div>
          </div>

          {/* Enroll / continue */}
          <div className="bg-pg-canvas border border-ui-border rounded-lg p-4 min-w-[200px]">
            {enrolled ? (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-st-success text-sm font-medium">
                  <CheckCircle className="w-4 h-4" /> Enrolled
                </div>
                <ProgressBar value={progress} />
                <button onClick={() => navigate(`/learn/${id}`)} className="btn-primary w-full justify-center">
                  {progress > 0 ? 'Continue Learning' : 'Start Learning'}
                </button>
                {user?.role === 'learner' && canRate && !myRating ? (
                  <button onClick={() => setRatingOpen(true)} className="btn-secondary w-full justify-center btn-sm">Rate this course</button>
                ) : myRating ? (
                  <div className="flex items-center gap-1.5">
                    <StarRating value={myRating.rating} readonly size="sm" />
                    <span className="text-xs text-ink-muted">Your rating</span>
                  </div>
                ) : user?.role === 'learner' && enrolled && !ratingLoading ? <p className="text-xs text-ink-muted">Complete all lessons to rate this course.</p> : null}
              </div>
            ) : canPlay ? (
              <div className="space-y-3"><p className="text-sm text-ink-secondary">Preview course videos</p><button onClick={() => videos[0] && navigate(`/learn/${id}?video=${videos[0]._id}`)} disabled={!videos.length} className="btn-primary w-full justify-center"><Play className="w-4 h-4" /> Play first video</button></div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-ink-secondary">Enroll to access all videos and track progress.</p>
                <button onClick={handleEnroll} className="btn-primary w-full justify-center">Enroll — Free</button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Video list */}
        <div className="lg:col-span-2 bg-pg-surface border border-ui-border rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-ui-border">
            <h2 className="text-sm font-semibold text-ink">Course Content</h2>
          </div>
          {videos.length === 0 ? (
            <div className="empty-state">
              <BookOpen className="empty-state-icon" />
              <p className="empty-state-title">No videos yet</p>
            </div>
          ) : (
            <div className="divide-y divide-ui-border">
              {videos.map((v) => (
                <div key={v._id} className="flex items-center gap-3 px-5 py-3.5 hover:bg-pg-canvas">
                  <button onClick={() => canPlay ? navigate(`/learn/${id}?video=${v._id}`) : handleEnroll()} className="flex items-center gap-3 flex-1 min-w-0 text-left group">
                    <div className="w-7 h-7 rounded border border-ui-border bg-pg-canvas flex items-center justify-center text-xs text-ink-muted flex-shrink-0 group-hover:border-accent/40">{canPlay ? <Play className="w-3 h-3" /> : <Lock className="w-3 h-3" />}</div>
                    <div className="flex-1 min-w-0"><p className="text-sm font-medium text-ink truncate group-hover:text-accent">{v.title}</p>{v.description && <p className="text-2xs text-ink-muted truncate mt-0.5">{v.description}</p>}<VideoPublisher addedBy={v.addedBy} /></div>
                    {v.hasAssessment && <span className="badge badge-blue flex-shrink-0">Quiz</span>}
                    {v.duration && <span className="text-2xs text-ink-muted flex-shrink-0">{v.duration}</span>}
                  </button>
                  {['instructor', 'admin', 'superAdmin'].includes(user?.role) && <button onClick={() => showViews(v)} className="btn-secondary btn-sm flex-shrink-0">Student views</button>}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Reviews */}
        {allRatings.length > 0 && (
          <div className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden h-fit">
            <div className="px-5 py-3.5 border-b border-ui-border">
              <h2 className="text-sm font-semibold text-ink">Reviews</h2>
            </div>
            <div className="divide-y divide-ui-border">
              {allRatings.slice(0,4).map((r,i) => (
                <div key={i} className="px-5 py-3.5">
                  <StarRating value={r.rating} readonly size="sm" />
                  {r.review && <p className="text-xs text-ink-secondary mt-1">{r.review}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {canPlay && (
        <div className="mt-6">
          <DocumentsPanel
            courseId={id}
            canManage={['admin', 'superAdmin'].includes(user?.role)}
            showCategorySelect={['admin', 'superAdmin'].includes(user?.role)}
            compact
            title="Course Documents"
            emptyTitle="No documents attached"
            emptyDescription="Uploaded PDF and DOCX brochures, guides, and study materials will appear here."
          />
        </div>
      )}

      <Modal open={ratingOpen} onClose={() => setRatingOpen(false)} title="Rate this Course">
        <div className="space-y-4">
          <div className="flex justify-center py-2">
            <StarRating value={ratingValue} onChange={setRatingValue} size="lg" />
          </div>
          <div className="field-group">
            <label className="field-label">Review (optional)</label>
            <textarea className="field resize-none h-24" placeholder="Share your experience…"
              value={reviewText} onChange={e => setReviewText(e.target.value)} />
          </div>
          <div className="flex gap-3">
            <button onClick={handleRating} className="btn-primary flex-1">Submit Rating</button>
            <button onClick={() => setRatingOpen(false)} className="btn-secondary">Cancel</button>
          </div>
        </div>
      </Modal>
      {ratingError && <p className="mt-3 text-center text-xs text-st-danger">{ratingError}</p>}
      <Modal open={!!viewVideo} onClose={() => setViewVideo(null)} title={`Students who viewed ${viewVideo?.title || ''}`}>
        {viewsLoading ? <div className="py-8 flex justify-center"><LoadingSpinner /></div> : viewsError ? <p className="py-8 text-center text-sm text-st-danger">{viewsError}</p> : viewRows.length === 0 ? <p className="py-8 text-center text-sm text-ink-muted">No students have viewed this video yet.</p> : <div className="divide-y divide-ui-border max-h-80 overflow-y-auto">{viewRows.map((row) => <div key={row.learner._id} className="py-3 flex items-center justify-between gap-3"><div><p className="text-sm font-medium text-ink">{row.learner.name}</p><p className="text-xs text-ink-muted">{row.learner.email}</p></div><div className="text-right text-xs text-ink-muted"><p>{row.views} view{row.views === 1 ? '' : 's'}</p><p>{new Date(row.lastViewedAt).toLocaleString()}</p></div></div>)}</div>}
      </Modal>
    </div>
  );
}
