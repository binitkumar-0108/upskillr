import { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/axiosInstance';
import { courseService } from '../api/courseService';

const AuthContext = createContext(null);

const STORAGE_KEY = 'upskillr_user';

// localStorage-backed enrollment and progress (since backend has no such endpoints)
const ENROLLMENTS_KEY = 'upskillr_enrollments';
const PROGRESS_KEY = 'upskillr_progress';
const RATINGS_KEY = 'upskillr_ratings';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [enrollments, setEnrollments] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(ENROLLMENTS_KEY) || '{}');
    } catch { return {}; }
  });

  const [progress, setProgress] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
    } catch { return {}; }
  });

  const [ratings, setRatings] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(RATINGS_KEY) || '{}');
    } catch { return {}; }
  });

  useEffect(() => {
    if (!user || user.role !== 'learner') { setEnrollments({}); return; }
    courseService.getMyEnrollments().then((rows) => {
      const next = {};
      rows.forEach(({ course, enrolledAt }) => { if (course?._id) next[`${user._id}_${course._id}`] = { enrolledAt, status: 'active' }; });
      setEnrollments(next);
    }).catch(() => {});
  }, [user?._id, user?.role]);

  useEffect(() => {
    localStorage.setItem(ENROLLMENTS_KEY, JSON.stringify(enrollments));
  }, [enrollments]);

  useEffect(() => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  }, [progress]);

  useEffect(() => {
    localStorage.setItem(RATINGS_KEY, JSON.stringify(ratings));
  }, [ratings]);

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

  const markVideoComplete = (courseId, videoId) => {
    if (!user) return;
    const key = `${user._id}_${courseId}_${videoId}`;
    setProgress((prev) => ({ ...prev, [key]: { completedAt: new Date().toISOString() } }));
  };

  const getCourseProgress = (courseId, totalVideos) => {
    if (!user || totalVideos === 0) return 0;
    const completed = Object.keys(progress).filter(
      (k) => k.startsWith(`${user._id}_${courseId}_`)
    ).length;
    return Math.round((completed / totalVideos) * 100);
  };

  // Rating helpers
  const getRating = (courseId) => {
    if (!user) return null;
    return ratings[`${user._id}_${courseId}`] || null;
  };

  const submitRating = (courseId, rating, review) => {
    if (!user) return;
    const key = `${user._id}_${courseId}`;
    setRatings((prev) => ({ ...prev, [key]: { rating, review, createdAt: new Date().toISOString() } }));
  };

  const getCourseRatings = (courseId) => {
    return Object.entries(ratings)
      .filter(([k]) => k.endsWith(`_${courseId}`))
      .map(([, v]) => v);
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
        getRating,
        submitRating,
        getCourseRatings,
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
