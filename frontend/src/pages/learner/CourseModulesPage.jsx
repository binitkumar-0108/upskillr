import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Play, Layers, Video } from 'lucide-react';
import toast from 'react-hot-toast';
import { courseService } from '../../api/courseService';
import { videoService } from '../../api/videoService';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import VideoPublisher from '../../components/common/VideoPublisher';

export default function CourseModulesPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isEnrolled, enroll } = useAuth();
  const [course, setCourse] = useState(null);
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    Promise.all([courseService.getById(id), videoService.getByCourse(id)])
      .then(([c, v]) => { setCourse(c); setVideos(v); })
      .catch((err) => { setError(err.response?.data?.message || 'Could not load course modules'); toast.error('Could not load course modules'); })
      .finally(() => setLoading(false));
  }, [id]);
  const enrolled = isEnrolled(id);
  const handleEnroll = async () => {
    try { await enroll(id); toast.success('Enrolled! You can now play the videos.'); }
    catch (err) { toast.error(err.response?.data?.message || 'Could not enroll in this course'); }
  };
  const modules = course?.modules || [];
  const ungrouped = videos.filter((video) => !modules.some((m) => String(m._id) === String(video.module)));
  if (loading) return <div className="flex justify-center py-32"><LoadingSpinner size="lg" /></div>;
  if (error || !course) return <div className="page-chrome py-16 text-center"><p className="text-sm text-st-danger mb-4">{error || 'Course not found'}</p><Link to="/my-courses" className="btn-secondary">Back to courses</Link></div>;
  const renderVideo = (video) => <button key={video._id} onClick={() => enrolled && navigate(`/learn/${id}?video=${video._id}`)} disabled={!enrolled} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-pg-canvas disabled:opacity-55"><Play className="w-4 h-4 text-accent flex-shrink-0" /><span className="text-sm text-ink flex-1">{video.title}<VideoPublisher addedBy={video.addedBy} /></span><span className="text-xs text-ink-muted">{enrolled ? 'Play' : 'Enroll to play'}</span></button>;
  return <div className="page-chrome animate-fade-in">
    <button onClick={() => navigate(`/courses/${id}`)} className="btn-ghost btn-sm flex items-center gap-1.5 mb-4 -ml-2"><ArrowLeft className="w-4 h-4" /> Course details</button>
    <div className="page-header"><div><p className="breadcrumb">Student learning</p><h1 className="page-title">{course.title} modules</h1><p className="text-sm text-ink-secondary mt-1">{modules.length} module{modules.length === 1 ? '' : 's'} · {videos.length} video{videos.length === 1 ? '' : 's'}</p></div>{enrolled ? <Link to={`/learn/${id}`} className="btn-primary"><Play className="w-4 h-4" /> Continue learning</Link> : <button onClick={handleEnroll} className="btn-primary">Enroll to access videos</button>}</div>
    {modules.length === 0 && videos.length === 0 ? <div className="empty-state bg-pg-surface border border-ui-border rounded-lg"><Layers className="empty-state-icon" /><p className="empty-state-title">No modules yet</p><p className="empty-state-desc">The instructor has not added course content yet.</p></div> : <div className="space-y-4">
      {modules.map((module, index) => { const items = videos.filter((video) => String(video.module) === String(module._id)); return <section key={module._id} className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden"><header className="px-5 py-4 border-b border-ui-border flex items-center gap-3"><Layers className="w-4 h-4 text-ink-secondary" /><div><h2 className="text-sm font-semibold text-ink">{index + 1}. {module.title}</h2><p className="text-xs text-ink-muted">{items.length} video{items.length === 1 ? '' : 's'}</p></div></header>{items.length ? <div className="divide-y divide-ui-border">{items.map(renderVideo)}</div> : <p className="p-4 text-sm text-ink-muted">No videos in this module yet.</p>}</section>; })}
      {ungrouped.length > 0 && <section className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden"><header className="px-5 py-4 border-b border-ui-border flex items-center gap-3"><Video className="w-4 h-4 text-ink-secondary" /><h2 className="text-sm font-semibold text-ink">Other videos</h2></header><div className="divide-y divide-ui-border">{ungrouped.map(renderVideo)}</div></section>}
    </div>}
  </div>;
}
