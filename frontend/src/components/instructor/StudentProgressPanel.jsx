import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, X } from 'lucide-react';
import { instructorService } from '../../api/instructorService';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 86400000;

const shortDate = (value) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const doneLabel = (value) => new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function StudentProgressPanel({ overview }) {
  const [mode, setMode] = useState('monthly');
  const [selectedKey, setSelectedKey] = useState(null);
  const [rows, setRows] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState('');

  const year = new Date().getFullYear();
  const monthly = overview?.monthlyProgress || Array(12).fill(0);
  const weekly = overview?.weeklyProgress || [];
  const totalLessons = overview?.totalLessons || 0;
  const lessonLearners = overview?.lessonLearners || 0;

  const bars = mode === 'monthly'
    ? monthly.map((value, index) => ({
      key: `m-${index}`,
      tick: MONTHS[index][0],
      title: `${value} ${value === 1 ? 'lesson' : 'lessons'} completed in ${MONTHS[index]} ${year}`,
      heading: `${MONTHS[index]} ${year}`,
      value,
      start: new Date(year, index, 1),
      end: new Date(year, index + 1, 1),
    }))
    : weekly.map((row) => {
      const start = new Date(row.weekStart);
      const end = new Date(start.getTime() + 7 * DAY);
      return {
        key: `w-${start.toISOString()}`,
        tick: shortDate(start),
        title: `${row.value} ${row.value === 1 ? 'lesson' : 'lessons'} completed in week of ${shortDate(start)}`,
        heading: `Week of ${shortDate(start)} – ${shortDate(new Date(end.getTime() - DAY))}`,
        value: row.value,
        start,
        end,
      };
    });

  const selected = bars.find((bar) => bar.key === selectedKey) || null;
  const maxValue = Math.max(1, ...bars.map((bar) => bar.value));
  const total = bars.reduce((sum, bar) => sum + bar.value, 0);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setListLoading(true);
    setListError('');
    instructorService.getProgressByPeriod({ start: selected.start.toISOString(), end: selected.end.toISOString() })
      .then((data) => { if (!cancelled) setRows(data); })
      .catch((error) => { if (!cancelled) { setRows([]); setListError(error.response?.data?.message || 'Could not load students'); } })
      .finally(() => { if (!cancelled) setListLoading(false); });
    return () => { cancelled = true; };
  }, [selected?.key]);

  const changeMode = (next) => {
    if (next === mode) return;
    setMode(next);
    setSelectedKey(null);
    setRows([]);
  };

  return (
    <section className="bg-pg-surface border border-ui-border rounded-lg overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-ui-border">
        <div>
          <h2 className="text-sm font-semibold text-ink">Student Progress</h2>
          <p className="text-2xs text-ink-muted">{mode === 'monthly' ? `${year} · monthly` : `Last ${weekly.length || 8} weeks`} · click a bar to see students</p>
        </div>
        <div className="flex items-center rounded-md border border-ui-border overflow-hidden flex-shrink-0">
          {['monthly', 'weekly'].map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => changeMode(option)}
              aria-pressed={mode === option}
              className={`px-2.5 py-1 text-2xs font-medium capitalize transition-colors ${mode === option ? 'bg-action text-white' : 'text-ink-secondary hover:bg-pg-canvas'}`}
            >
              {option}
            </button>
          ))}
        </div>
      </header>

      <div className="px-5 pt-4">
        <div className="flex gap-6">
          <div>
            <p className="text-xl font-bold text-ink">{totalLessons.toLocaleString()}</p>
            <p className="text-2xs text-ink-secondary">Lessons completed</p>
          </div>
          <div>
            <p className="text-xl font-bold text-ink">{lessonLearners.toLocaleString()}</p>
            <p className="text-2xs text-ink-secondary">Learners with progress</p>
          </div>
        </div>
      </div>

      <div className="p-5">
        <div className="flex items-end gap-1 h-24 overflow-x-auto pb-2">
          {bars.map((bar) => {
            const isSelected = bar.key === selectedKey;
            return (
              <button
                key={bar.key}
                type="button"
                onClick={() => setSelectedKey(isSelected ? null : bar.key)}
                title={bar.title}
                aria-label={bar.title}
                className="flex-1 h-full whitespace-nowrap flex flex-col items-center justify-end gap-1 group"
              >
                <span className={`text-2xs ${isSelected ? 'text-accent font-semibold' : 'text-ink-muted'}`}>{bar.value || ''}</span>
                <div
                  className={`w-full rounded-sm transition-colors ${isSelected ? 'bg-accent' : 'bg-accent group-hover:bg-accent-hover'}`}
                  style={{ height: `calc((100% - 40px) * ${bar.value / maxValue})`, minHeight: bar.value ? '4px' : '1px', opacity: bar.value ? (isSelected ? 1 : 0.8) : 0.16 }}
                />
                <span className={`text-2xs whitespace-nowrap ${isSelected ? 'text-accent font-semibold' : 'text-ink-muted'}`}>{bar.tick}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between mt-3 gap-2">
          <p className="text-2xs text-ink-muted"><span className="font-semibold text-ink">{total}</span> lessons {mode === 'monthly' ? `in ${year}` : `in the last ${bars.length} weeks`}</p>
          <Link to="/instructor/students" className="text-2xs text-accent hover:underline flex items-center gap-1 flex-shrink-0">All students <ArrowRight className="w-3 h-3" /></Link>
        </div>
      </div>

      {selected && (
        <div className="border-t border-ui-border">
          <div className="flex items-center justify-between gap-2 px-5 py-3 bg-pg-canvas">
            <div>
              <p className="text-xs font-semibold text-ink">{selected.heading}</p>
              <p className="text-2xs text-ink-muted">{selected.value} {selected.value === 1 ? 'lesson' : 'lessons'} completed</p>
            </div>
            <button type="button" onClick={() => setSelectedKey(null)} className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-pg-canvas" aria-label="Close student list">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {listLoading ? (
            <p className="px-5 py-6 text-center text-xs text-ink-muted">Loading students…</p>
          ) : listError ? (
            <p className="px-5 py-6 text-center text-xs text-st-danger">{listError}</p>
          ) : rows.length === 0 ? (
            <p className="px-5 py-6 text-center text-xs text-ink-muted">No lessons completed in this period.</p>
          ) : (
            <ul className="max-h-64 overflow-y-auto divide-y divide-ui-border">
              {rows.map((row) => (
                <li key={row.learnerId} className="px-5 py-2.5 flex items-start gap-2.5">
                  <div className="w-6 h-6 rounded-full bg-accent-light flex items-center justify-center text-accent text-2xs font-bold flex-shrink-0">
                    {row.learnerName?.[0]?.toUpperCase() || '?'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-ink truncate">{row.learnerName}</p>
                      <span className="text-2xs text-ink-muted whitespace-nowrap">{row.progress}% course</span>
                    </div>
                    <p className="text-2xs text-ink-muted truncate">{row.lessons} {row.lessons === 1 ? 'lesson' : 'lessons'} · {row.videos.join(', ')}</p>
                  </div>
                  <time className="text-2xs text-ink-muted whitespace-nowrap">{doneLabel(row.lastCompletedAt)}</time>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
