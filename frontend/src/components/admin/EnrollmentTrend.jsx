import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { courseService } from '../../api/courseService';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 86400000;

const shortDate = (value) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const joinedLabel = (value) => new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function EnrollmentTrend({ summary }) {
  const [mode, setMode] = useState('monthly');
  const [selectedKey, setSelectedKey] = useState(null);
  const [rows, setRows] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState('');

  const year = new Date().getFullYear();
  const monthly = summary.enrollmentTrend || Array(12).fill(0);
  const weekly = summary.weeklyTrend || [];

  const bars = mode === 'monthly'
    ? monthly.map((count, index) => ({
      key: `m-${index}`,
      tick: MONTHS[index][0],
      title: `${count} ${count === 1 ? 'enrollment' : 'enrollments'} in ${MONTHS[index]} ${year}`,
      heading: `${MONTHS[index]} ${year}`,
      count,
      start: new Date(year, index, 1),
      end: new Date(year, index + 1, 1),
    }))
    : weekly.map((row) => {
      const start = new Date(row.weekStart);
      const end = new Date(start.getTime() + 7 * DAY);
      return {
        key: `w-${start.toISOString()}`,
        tick: shortDate(start),
        title: `${row.count} ${row.count === 1 ? 'enrollment' : 'enrollments'} in week of ${shortDate(start)}`,
        heading: `Week of ${shortDate(start)} – ${shortDate(new Date(end.getTime() - DAY))}`,
        count: row.count,
        start,
        end,
      };
    });

  const selected = bars.find((bar) => bar.key === selectedKey) || null;
  const maxCount = Math.max(1, ...bars.map((bar) => bar.count));
  const total = bars.reduce((sum, bar) => sum + bar.count, 0);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setListLoading(true);
    setListError('');
    courseService.getEnrollmentsByPeriod({ start: selected.start.toISOString(), end: selected.end.toISOString() })
      .then((data) => { if (!cancelled) setRows(data); })
      .catch((error) => { if (!cancelled) { setRows([]); setListError(error.response?.data?.message || 'Could not load enrollments'); } })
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
          <h2 className="text-sm font-semibold text-ink">Enrollments</h2>
          <p className="text-2xs text-ink-muted">{mode === 'monthly' ? `${year} · monthly` : `Last ${weekly.length || 8} weeks`} · click a bar to see learners</p>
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

      <div className="p-5">
        <div className="flex items-end gap-1 h-28 overflow-x-auto pb-2">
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
                <span className={`text-2xs ${isSelected ? 'text-accent font-semibold' : 'text-ink-muted'}`}>{bar.count || ''}</span>
                <div
                  className={`w-full rounded-sm transition-colors ${isSelected ? 'bg-accent' : 'bg-accent group-hover:bg-accent-hover'}`}
                  style={{ height: `calc((100% - 40px) * ${bar.count / maxCount})`, minHeight: bar.count ? '4px' : '1px', opacity: bar.count ? (isSelected ? 1 : 0.8) : 0.16 }}
                />
                <span className={`text-2xs whitespace-nowrap ${isSelected ? 'text-accent font-semibold' : 'text-ink-muted'}`}>{bar.tick}</span>
              </button>
            );
          })}
        </div>
        <p className="text-2xs text-ink-muted mt-3"><span className="font-semibold text-ink">{total}</span> {mode === 'monthly' ? `enrollments in ${year}` : `enrollments in the last ${bars.length} weeks`}</p>
      </div>

      {selected && (
        <div className="border-t border-ui-border">
          <div className="flex items-center justify-between gap-2 px-5 py-3 bg-pg-canvas">
            <div>
              <p className="text-xs font-semibold text-ink">{selected.heading}</p>
              <p className="text-2xs text-ink-muted">{selected.count} {selected.count === 1 ? 'enrollment' : 'enrollments'}</p>
            </div>
            <button type="button" onClick={() => setSelectedKey(null)} className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-pg-canvas" aria-label="Close enrollment list">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {listLoading ? (
            <p className="px-5 py-6 text-center text-xs text-ink-muted">Loading enrollments…</p>
          ) : listError ? (
            <p className="px-5 py-6 text-center text-xs text-st-danger">{listError}</p>
          ) : rows.length === 0 ? (
            <p className="px-5 py-6 text-center text-xs text-ink-muted">No enrollments in this period.</p>
          ) : (
            <ul className="max-h-64 overflow-y-auto divide-y divide-ui-border">
              {rows.map((row) => (
                <li key={row._id} className="px-5 py-2.5 flex items-start gap-2.5">
                  <div className="w-6 h-6 rounded-full bg-accent-light flex items-center justify-center text-accent text-2xs font-bold flex-shrink-0">
                    {row.learnerName?.[0]?.toUpperCase() || '?'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-ink truncate">{row.learnerName}</p>
                    <p className="text-2xs text-ink-muted truncate">{row.learnerEmail} · {row.courseTitle}</p>
                  </div>
                  <time className="text-2xs text-ink-muted whitespace-nowrap">{joinedLabel(row.enrolledAt)}</time>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
