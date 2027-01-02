import { Link } from 'react-router-dom';
import { PlayCircle, CheckCircle, BookOpen } from 'lucide-react';
import ProgressBar from './ProgressBar';

export default function CourseCard({ course, enrolled = false, progress = 0 }) {
  return (
    <Link
      to={`/courses/${course._id}`}
      className="flex min-w-0 flex-col bg-pg-surface border border-ui-border rounded-lg shadow-surface
                 hover:border-accent/30 hover:shadow-elevated transition-all group"
    >
      {/* Thumbnail strip */}
      <div className="h-36 rounded-t-lg bg-accent-light overflow-hidden flex items-center justify-center
                      border-b border-ui-border relative">
        <BookOpen className="w-8 h-8 text-accent/30" />
        {course.category && (
          <span className="badge badge-blue absolute top-3 left-3 max-w-[calc(100%-3.5rem)] truncate block" title={course.category}>{course.category}</span>
        )}
        {enrolled && (
          <span className="absolute top-3 right-3">
            {progress === 100
              ? <CheckCircle className="w-4 h-4 text-st-success" />
              : <PlayCircle className="w-4 h-4 text-accent" />
            }
          </span>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-sm font-semibold text-ink leading-snug group-hover:text-accent
                       transition-colors line-clamp-2 mb-1">
          {course.title}
        </h3>
        <p className="mb-2 truncate text-xs text-ink-secondary" title={course.instructor?.name}>
          {course.instructor?.name
            ? <>Taught by <span className="font-medium text-accent">{course.instructor.name}</span></>
            : 'Instructor unavailable'}
        </p>
        {course.description && (
          <p className="text-xs text-ink-secondary line-clamp-2 mb-3">
            {course.description}
          </p>
        )}

        {enrolled ? (
          <div className="mt-auto space-y-2 pt-1">
            <ProgressBar value={progress} showLabel />
            <div className="flex items-center justify-between">
              <span className={`badge ${progress === 100 ? 'badge-green' : progress > 0 ? 'badge-blue' : 'badge-gray'}`}>
                {progress === 100 ? 'Completed' : progress > 0 ? 'In progress' : 'Not started'}
              </span>
              <span className="text-2xs text-ink-muted group-hover:text-accent font-medium transition-colors">
                {progress === 100 ? 'Review →' : progress > 0 ? 'Continue →' : 'Start →'}
              </span>
            </div>
          </div>
        ) : (
          <div className="mt-auto flex items-center justify-between pt-1">
            <span className={course.isPublished ? 'badge badge-green' : 'badge badge-yellow'}>
              {course.isPublished ? 'Published' : 'Draft'}
            </span>
            <span className="text-2xs text-ink-muted group-hover:text-accent font-medium transition-colors">
              View course →
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}
