import { Play, Users } from 'lucide-react';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (value) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const watchedLabel = (value) => new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function VideoViewsPanel({ overview }) {
  const monthly = overview?.monthlyViews || Array.from({ length: 12 }, (_, index) => ({ month: index + 1, value: 0 }));
  const weekly = overview?.weeklyViews || [];
  const topVideos = overview?.topVideos || [];
  const recentViewers = overview?.recentViewers || [];
  const totalViews = overview?.totalViews || 0;
  const uniqueViewers = overview?.uniqueViewers || 0;

  const thisMonth = monthly[new Date().getMonth()]?.value || 0;
  const thisWeek = weekly.at(-1)?.value || 0;
  const maxMonth = Math.max(1, ...monthly.map((row) => row.value));
  const maxWeek = Math.max(1, ...weekly.map((row) => row.value));

  return (
    <section className="mt-6 bg-pg-surface border border-ui-border rounded-lg overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-ui-border">
        <div className="flex items-center gap-2">
          <Play className="w-4 h-4 text-ink-secondary" />
          <div>
            <h2 className="text-sm font-semibold text-ink">Video views</h2>
            <p className="text-2xs text-ink-muted">Watch data for videos in your courses</p>
          </div>
        </div>
        <span className="text-2xs text-ink-muted">Counts repeat views</span>
      </header>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-ui-border border-b border-ui-border">
        <div className="px-5 py-4">
          <p className="text-2xl font-bold text-ink">{totalViews.toLocaleString()}</p>
          <p className="text-xs text-ink-secondary mt-0.5">Total views</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-2xl font-bold text-ink">{uniqueViewers.toLocaleString()}</p>
          <p className="text-xs text-ink-secondary mt-0.5 flex items-center gap-1"><Users className="w-3 h-3" /> Unique viewers</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-2xl font-bold text-ink">{thisMonth.toLocaleString()}</p>
          <p className="text-xs text-ink-secondary mt-0.5">Views in {MONTHS[new Date().getMonth()]}</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-2xl font-bold text-ink">{thisWeek.toLocaleString()}</p>
          <p className="text-xs text-ink-secondary mt-0.5">Views this week</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 p-5 border-b border-ui-border">
        <div>
          <div className="flex items-baseline justify-between mb-3">
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wide">Monthly views</h3>
            <span className="text-2xs text-ink-muted">{new Date().getFullYear()}</span>
          </div>
          <div className="flex items-end gap-1.5 h-28 overflow-x-auto pb-2">
            {monthly.map((row, index) => (
              <div key={MONTHS[index]} className="flex-1 h-full flex flex-col justify-end items-center gap-1" title={`${row.value} views in ${MONTHS[index]}`}>
                <span className="text-2xs text-ink-muted whitespace-nowrap">{row.value || ''}</span>
                <div className="w-full rounded-sm bg-accent" style={{ height: `calc((100% - 40px) * ${row.value / maxMonth})`, minHeight: row.value ? '4px' : '1px', opacity: row.value ? 0.85 : 0.15 }} />
                <span className="text-2xs text-ink-muted">{MONTHS[index][0]}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <div className="flex items-baseline justify-between mb-3">
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wide">Weekly views</h3>
            <span className="text-2xs text-ink-muted">Last {weekly.length || 8} weeks</span>
          </div>
          <div className="flex items-end gap-2 h-28 overflow-x-auto pb-2">
            {weekly.map((row) => (
              <div key={String(row.weekStart)} className="flex-1 h-full flex flex-col justify-end items-center gap-1" title={`${row.value} views in week of ${shortDate(row.weekStart)}`}>
                <span className="text-2xs text-ink-muted whitespace-nowrap">{row.value || ''}</span>
                <div className="w-full rounded-sm bg-accent" style={{ height: `calc((100% - 40px) * ${row.value / maxWeek})`, minHeight: row.value ? '4px' : '1px', opacity: row.value ? 0.85 : 0.15 }} />
                <span className="text-2xs text-ink-muted whitespace-nowrap">{shortDate(row.weekStart)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-0 lg:divide-x divide-ui-border">
        <div className="lg:col-span-2 overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-ui-border">
            <h3 className="text-sm font-semibold text-ink">Most watched videos</h3>
          </div>
          {topVideos.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-ink-muted">No video views yet. Views appear when students watch your lectures.</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Video</th>
                  <th className="hidden sm:table-cell">Course</th>
                  <th className="text-right">Views</th>
                  <th className="text-right hidden md:table-cell">Viewers</th>
                </tr>
              </thead>
              <tbody>
                {topVideos.map((row) => (
                  <tr key={String(row.videoId)}>
                    <td className="text-sm text-ink max-w-[240px] truncate">{row.title || 'Untitled video'}</td>
                    <td className="hidden sm:table-cell text-xs text-ink-secondary max-w-[200px] truncate">{row.courseTitle || '—'}</td>
                    <td className="text-right text-sm font-medium text-ink">{row.views.toLocaleString()}</td>
                    <td className="text-right hidden md:table-cell text-xs text-ink-muted">{row.learners}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div>
          <div className="px-5 py-3.5 border-b border-ui-border">
            <h3 className="text-sm font-semibold text-ink">Recent viewers</h3>
          </div>
          {recentViewers.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-ink-muted">No views yet.</p>
          ) : (
            <ul className="divide-y divide-ui-border">
              {recentViewers.map((row) => (
                <li key={row._id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-ink truncate">{row.learnerName}</p>
                    <time className="text-2xs text-ink-muted whitespace-nowrap">{watchedLabel(row.lastViewedAt)}</time>
                  </div>
                  <p className="text-2xs text-ink-muted truncate mt-0.5">{row.videoTitle}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
