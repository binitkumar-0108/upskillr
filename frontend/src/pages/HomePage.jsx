import { Link, Navigate } from 'react-router-dom';
import { ArrowRight, ChartNoAxesColumn, ChevronDown, ClipboardCheck, GraduationCap, MonitorPlay } from 'lucide-react';
import ThemeToggle from '../components/common/ThemeToggle';
import { useAuth } from '../context/AuthContext';

const features = [
  {
    icon: MonitorPlay,
    title: 'Video lessons',
    description: 'Follow each lesson in order and revisit videos and course notes whenever you need a refresher.',
  },
  {
    icon: ClipboardCheck,
    title: 'Practice quizzes',
    description: 'Check your understanding with short quizzes and review your answers right away.',
  },
  {
    icon: ChartNoAxesColumn,
    title: 'Progress tracking',
    description: 'See which lessons you’ve completed and what’s left to finish in each course.',
  },
];

const questions = [
  ['How do I start a course?', 'Create a learner account, browse Courses, and choose a course to enroll in. You can find it again under My Learning.'],
  ['Is enrollment free?', 'Yes. You can enroll in any course in the catalog for free.'],
  ['How do I unlock the next lesson?', 'Mark the current video as complete. If the lesson has a quiz, pass it to unlock the next video. You can retry the quiz if needed.'],
  ['Can I teach on UpSkillr?', 'Yes. Choose Instructor when you sign up. You can start building courses right away. Your published courses appear in the catalog once an administrator verifies your account.'],
];

export default function HomePage() {
  const { user } = useAuth();
  if (user) return <Navigate to="/dashboard" replace />;

  return (
    <div id="home" className="min-h-screen bg-home-page font-['DM_Sans',sans-serif] text-ink">
      <header className="border-b border-ui-border/80">
        <div className="mx-auto flex min-h-[72px] max-w-6xl flex-wrap items-center justify-between gap-1 px-3 py-2 sm:px-8">
          <a href="#home" className="flex items-center gap-1 text-lg sm:gap-2 sm:text-xl font-bold tracking-tight">
            <GraduationCap size={26} className="text-home-brand" aria-hidden="true" />
            UpSkillr
          </a>
          <nav aria-label="Main" className="hidden items-center gap-5 lg:gap-9 text-base font-medium text-ink-secondary md:flex">
            <a href="#home" className="hover:text-ink">Home</a>
            <a href="#features" className="hover:text-ink">Features</a>
            <a href="#faq" className="hover:text-ink">FAQs</a>
          </nav>
          <div className="flex items-center gap-2 text-sm font-semibold sm:gap-5 sm:text-base">
            <ThemeToggle />
            <Link to="/login" state={{ fromHome: true }} className="hover:underline">Sign in</Link>
            <Link to="/register" state={{ fromHome: true }} className="rounded-lg bg-home-button px-3 py-2.5 text-home-label hover:bg-home-hover sm:px-5">
              Sign up
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="bg-home-hero px-5 py-16 text-center sm:py-20 lg:py-24">
          <h1 className="text-[clamp(2.5rem,6vw,4.75rem)] font-semibold leading-[1.07] tracking-[-0.055em]">
            Learn new skills<br />
            <span className="text-home-brand">at your own pace.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-lg text-base leading-relaxed text-ink-secondary sm:text-lg">
            Watch video lessons, practice with quizzes, and track your progress across courses in one place.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-base font-semibold sm:text-md">
            <Link to="/register" state={{ fromHome: true }} className="inline-flex h-12 items-center gap-2 rounded-lg bg-home-button px-5 text-home-label hover:bg-home-hover sm:px-6">
              Start learning <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link to="/register" state={{ role: 'instructor', fromHome: true }}
              className="inline-flex h-12 items-center rounded-lg border border-ui-border-strong px-5 hover:bg-home-card/60 sm:px-6">
              Teach on UpSkillr
            </Link>
          </div>
        </section>

        <section id="features" aria-label="Learning features" className="mx-auto grid max-w-6xl gap-5 px-5 py-12 sm:px-8 md:grid-cols-3 md:py-16">
          {features.map(({ icon: Icon, title, description }) => (
            <article key={title} className="rounded-xl border border-ui-border bg-home-card p-6 lg:p-7">
              <Icon size={28} strokeWidth={1.7} className="text-home-brand" aria-hidden="true" />
              <h2 className="mt-5 text-lg font-semibold tracking-tight sm:text-xl">{title}</h2>
              <p className="mt-2 text-md leading-relaxed text-ink-secondary">{description}</p>
            </article>
          ))}
        </section>

        <section id="faq" className="mx-auto max-w-3xl px-5 pb-16 pt-5 sm:px-8 sm:pb-24">
          <h2 className="mb-7 text-center text-2xl font-semibold tracking-tight sm:text-3xl">Frequently asked questions</h2>
          {questions.map(([question, answer]) => (
            <details key={question} className="group border-b border-ui-border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-5 text-lg font-medium [&::-webkit-details-marker]:hidden">
                {question}
                <ChevronDown size={18} className="shrink-0 text-ink-muted group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="pb-5 pr-5 text-md leading-relaxed text-ink-secondary">{answer}</p>
            </details>
          ))}
        </section>
      </main>

      <footer className="border-t border-ui-border">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-3 items-center justify-between px-5 py-6 text-sm text-ink-secondary sm:px-8">
          <span>© {new Date().getFullYear()} UpSkillr</span>
          <a href="#home" className="hover:underline">Back to top ↑</a>
        </div>
      </footer>
    </div>
  );
}
