import { useLayoutEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import ThemeToggle from '../../components/common/ThemeToggle';

export default function AuthLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const preparedKey = useRef(null);

  useLayoutEffect(() => {
    if (location.state?.fromHome || preparedKey.current === location.key) return;
    preparedKey.current = location.key;

    // Direct visits, sign-outs and protected redirects may have no home entry.
    // Keep the original form URL and any post-login destination intact.
    const { pathname, search, hash, state } = location;
    navigate('/', { replace: true });
    navigate({ pathname, search, hash }, { state: { ...state, fromHome: true } });
  }, [location, navigate]);

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-pg-canvas px-4 py-20">
      <div className="absolute inset-x-4 top-4 flex items-center justify-between sm:inset-x-6 sm:top-6">
        <button type="button" onClick={() => navigate(-1)} className="btn-secondary">
          <ArrowLeft size={16} aria-hidden="true" /> Back to home
        </button>
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm">
        <Outlet />
      </div>
    </main>
  );
}
