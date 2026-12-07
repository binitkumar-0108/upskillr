import { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/axiosInstance';
import { courseService } from '../api/courseService';
import { progressService } from '../api/progressService';

const AuthContext = createContext(null);

const STORAGE_KEY = 'upskillr_user';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [enrollments, setEnrollments] = useState({});
  const [progress, setProgress] = useState({});
  const learnerId = user?._id;
  const learnerRole = user?.role;

  useEffect(() => {
    if (!learnerId || learnerRole !== 'learner') { setEnrollments({}); setProgress({}); return undefined; }
    let current = true;
    Promise.all([courseService.getMyEnrollments(), progressService.getMine()]).then(([rows, completedLessons]) => {
      if (!current) return;
      const next = {};
      rows.forEach(({ course, enrolledAt }) => { if (course?._id) next[`${learnerId}_${course._id}`] = { enrolledAt, status: 'active' }; });
      setEnrollments(next);
      const completed = {};
      completedLessons.forEach(({ courseId, videoId, completedAt }) => { completed[`${learnerId}_${courseId}_${videoId}`] = { completedAt }; });
      setProgress(completed);
    }).catch(() => {});
    return () => { current = false; };
  }, [learnerId, learnerRole]);

  const login = async (email, password) => {
    try {
      const { data } = await api.post('/auth/login', { email, password });
      const safe = { ...data.user, token: data.token };
      setUser(safe); localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
      return { success: true, user: safe };
    } catch (error) { return { success: false, message: error.response?.data?.message || 'Unable to sign in' }; }
  };

  const register = async (name, email, password, role = 'learner') => {
    try {
      const { data } = await api.post('/auth/register', { name, email, password, role });
      const safe = { ...data.user, token: data.token };
      setUser(safe); localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
      return { success: true, user: safe };
    } catch (error) { return { success: false, message: error.response?.data?.message || 'Unable to create account' }; }
  };

  const setupSuperAdmin = async (name, email, password, setupKey) => {
    try {
      const { data } = await api.post('/auth/bootstrap-superadmin', { name, email, password, setupKey });
      const safe = { ...data.user, token: data.token };
      setUser(safe); localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
      return { success: true, user: safe };
    } catch (error) { return { success: false, message: error.response?.data?.message || 'Unable to set up Super Admin' }; }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  // Enrollment helpers
  const isEnrolled = (courseId) => {
    if (!user) return false;
    const key = `${user._id}_${courseId}`;
    return !!enrollments[key];
  };

  const enroll = async (courseId) => {
    if (!user || user.role !== 'learner') return;
    await courseService.enroll(courseId);
    const key = `${user._id}_${courseId}`;
    setEnrollments((prev) => ({ ...prev, [key]: { enrolledAt: new Date().toISOString(), status: 'active' } }));
  };

  const getMyEnrollments = () => {
    if (!user) return [];
    return Object.entries(enrollments)
      .filter(([k]) => k.startsWith(user._id + '_'))
      .map(([k, v]) => ({ courseId: k.replace(user._id + '_', ''), ...v }));
  };

  // Progress helpers
  const isVideoCompleted = (courseId, videoId) => {
    if (!user) return false;
    const key = `${user._id}_${courseId}_${videoId}`;
    return !!progress[key];
  };

  const markVideoComplete = async (courseId, videoId) => {
    if (!user || user.role !== 'learner') throw new Error('Only learners can mark lessons complete');
    const saved = await progressService.completeLesson(courseId, videoId);
    const key = `${user._id}_${courseId}_${videoId}`;
    setProgress((prev) => ({ ...prev, [key]: { completedAt: saved.completedAt } }));
    return saved;
  };

  const getCourseProgress = (courseId, totalVideos) => {
    if (!user || totalVideos === 0) return 0;
    const completed = Object.keys(progress).filter(
      (k) => k.startsWith(`${user._id}_${courseId}_`)
    ).length;
    return Math.round((completed / totalVideos) * 100);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        register,
        setupSuperAdmin,
        logout,
        isEnrolled,
        enroll,
        getMyEnrollments,
        isVideoCompleted,
        markVideoComplete,
        getCourseProgress,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
