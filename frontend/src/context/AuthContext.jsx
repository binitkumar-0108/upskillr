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
  const [loadedLearnerId, setLoadedLearnerId] = useState(null);
  const [progress, setProgress] = useState({});
  const [assessmentProgress, setAssessmentProgress] = useState({});
  const learnerId = user?._id;
  const learnerRole = user?.role;

  useEffect(() => {
    if (!learnerId || learnerRole !== 'learner') { setLoadedLearnerId(null); setEnrollments({}); setProgress({}); setAssessmentProgress({}); return undefined; }
    let current = true;
    courseService.getMyEnrollments().then((rows) => {
      if (!current) return;
      const next = {};
      rows.forEach(({ course, enrolledAt }) => { if (course?._id) next[`${learnerId}_${course._id}`] = { enrolledAt, status: 'active' }; });
      setEnrollments(next);
    }).catch(() => {
      if (current) setEnrollments({});
    }).finally(() => {
      if (current) setLoadedLearnerId(learnerId);
    });
    Promise.all([
      progressService.getMine(),
      progressService.getMyAssessments().catch(() => []),
    ]).then(([completedLessons, completedAssessments]) => {
      if (!current) return;
      const completed = {};
      completedLessons.forEach(({ courseId, videoId, completedAt }) => { completed[`${learnerId}_${courseId}_${videoId}`] = { completedAt }; });
      setProgress(completed);
      const assessments = {};
      completedAssessments.forEach(({ courseId, assessmentId, bestPercentage, passed, completedAt }) => {
        assessments[`${learnerId}_${courseId}_${assessmentId}`] = { bestPercentage, passed, completedAt };
      });
      setAssessmentProgress(assessments);
    }).catch(() => {});
    return () => { current = false; };
  }, [learnerId, learnerRole]);

  const login = async (email, password) => {
    try {
      const { data } = await api.post('/auth/login', { email, password });
      const safe = { ...data.user, token: data.token };
      setUser(safe); localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
      return { success: true, user: safe };
    } catch (error) {
      return {
        success: false,
        code: error.response?.data?.code,
        invalidCredentials: error.response?.status === 401,
        message: error.response?.data?.message || 'Unable to sign in',
      };
    }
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

  const updateProfile = async (name) => {
    try {
      const { data } = await api.patch('/auth/me', { name });
      setUser((prev) => {
        const next = { ...prev, ...data.user };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        return next;
      });
      return { success: true, user: data.user };
    } catch (error) {
      return { success: false, message: error.response?.data?.message || 'Could not update profile' };
    }
  };

  const changePassword = async (currentPassword, newPassword) => {
    try {
      const { data } = await api.patch('/auth/password', { currentPassword, newPassword });
      return { success: true, message: data.message };
    } catch (error) {
      return { success: false, message: error.response?.data?.message || 'Could not update password' };
    }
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

  const isAssessmentCompleted = (courseId, assessmentId) => {
    if (!user) return false;
    const entry = assessmentProgress[`${user._id}_${courseId}_${assessmentId}`];
    return Boolean(entry?.passed);
  };

  const markAssessmentComplete = (courseId, assessmentId, { bestPercentage, passed }) => {
    if (!user) return;
    const key = `${user._id}_${courseId}_${assessmentId}`;
    setAssessmentProgress((prev) => ({ ...prev, [key]: { bestPercentage, passed, completedAt: new Date().toISOString() } }));
  };

  /**
   * Courses without assessments keep the original video-only percentage.
   * Courses with assessments count each lecture's video and assessment as separate activities.
   */
  const getCourseProgress = (courseId, totalVideos, totalAssessments = 0) => {
    const activities = totalVideos + totalAssessments;
    if (!user || activities === 0) return 0;
    const prefix = `${user._id}_${courseId}_`;
    const completedVideos = Object.keys(progress).filter((k) => k.startsWith(prefix)).length;
    const completedAssessments = Object.keys(assessmentProgress).filter((k) => k.startsWith(prefix) && assessmentProgress[k]?.passed).length;
    return Math.min(100, Math.round(((completedVideos + completedAssessments) / activities) * 100));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        register,
        setupSuperAdmin,
        updateProfile,
        changePassword,
        logout,
        isEnrolled,
        enrollmentsLoading: learnerRole === 'learner' && loadedLearnerId !== learnerId,
        enroll,
        getMyEnrollments,
        isVideoCompleted,
        markVideoComplete,
        isAssessmentCompleted,
        markAssessmentComplete,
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
