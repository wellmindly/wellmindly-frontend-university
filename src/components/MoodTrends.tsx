import { useRef, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import api, { apiErrorMessage } from '../services/api';
import type { GroupDimension, GroupView, MoodTrend, MoodWeek, UniversityMetrics } from '../types';
import { formatCount } from '../lib/metrics';
import { anyMoodShown, groupLabel, MOOD_SCALE_NOTE, OPTIONAL_DETAILS_NOTE, ratingText, weekLabel } from '../lib/mood';

/**
 * Mood trends: weekly campus mood from students' daily check-ins, and the same by year of study.
 * Year is the only group view: the API refuses any other (a second dimension could be subtracted
 * from the first to isolate small groups). Shown exactly as the API sends it:
 *  - a hidden week, group or band reads "Hidden: fewer than 10 students", never zero;
 *  - band shares are campus-wide only; the API never splits them by group;
 *  - no per-student figure exists here.
 */

type View = 'all' | GroupDimension;

const VIEWS: { id: View; label: string }[] = [
  { id: 'all', label: 'All students' },
  { id: 'yearOfStudy', label: 'By year' },
];

interface Props {
  trend: MoodTrend | undefined;
  minCohort: number;
}

export function MoodTrends({ trend, minCohort }: Props) {
  const [view, setView] = useState<View>('all');
  const [groups, setGroups] = useState<GroupView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only the latest request may update the view (switching quickly between views).
  const latest = useRef(0);

  const load = (dimension: GroupDimension) => {
    const id = ++latest.current;
    setLoading(true);
    setError(null);
    setGroups(null);
    api
      .get<UniversityMetrics>('/university/metrics', { params: { groupBy: dimension } })
      .then(({ data }) => {
        if (id !== latest.current) return;
        if (data.groups && data.groups.dimension === dimension) setGroups(data.groups);
        else setError('Group figures are not available yet. Please try again later.');
      })
      .catch((err) => {
        if (id === latest.current) setError(apiErrorMessage(err, 'Group figures are unavailable right now. Please try again in a few minutes.'));
      })
      .finally(() => {
        if (id === latest.current) setLoading(false);
      });
  };

  const choose = (next: View) => {
    setView(next);
    if (next === 'all') {
      latest.current++; // drop any request still running
      setLoading(false);
      setError(null);
      return;
    }
    load(next);
  };

  // An older API sends no mood figures: nothing to show yet.
  if (!trend) return null;

  const hiddenCaption = `Hidden: fewer than ${minCohort} students`;

  return (
    <section aria-labelledby="mood-heading" className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-4 break-inside-avoid">
      <div>
        <h2 id="mood-heading" className="text-sm font-black text-slate-900">Mood trends</h2>
        <p className="text-xs text-slate-600 font-semibold mt-1 leading-relaxed">
          The average of students' daily mood check-ins ({MOOD_SCALE_NOTE}) for each of the last {trend.weeks.length} complete
          weeks. Each student counts once a week, however often they check in. A week with fewer than {minCohort} students
          is hidden.
        </p>
      </div>

      <fieldset className="print:hidden">
        <legend className="sr-only">Show mood trends for</legend>
        <div className="inline-flex flex-wrap gap-1 rounded-2xl bg-slate-100 p-1">
          {VIEWS.map((v) => (
            <label
              key={v.id}
              className={`min-h-11 inline-flex items-center px-4 rounded-xl text-xs font-bold cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-teal-600 ${
                view === v.id ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <input
                type="radio"
                name="mood-view"
                value={v.id}
                checked={view === v.id}
                onChange={() => choose(v.id)}
                className="sr-only"
              />
              {v.label}
            </label>
          ))}
        </div>
      </fieldset>

      {view === 'all' ? (
        <CampusWeeks trend={trend} hiddenCaption={hiddenCaption} minCohort={minCohort} />
      ) : (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-slate-700">{OPTIONAL_DETAILS_NOTE}.</p>
          {loading && (
            <div aria-busy="true" className="h-40 rounded-2xl bg-slate-100 animate-pulse">
              <span className="sr-only">Loading group figures…</span>
            </div>
          )}
          {error && !loading && (
            <div role="alert" className="bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-2">
                <p className="text-xs font-semibold text-rose-900">{error}</p>
                <button
                  type="button"
                  onClick={() => load(view)}
                  className="min-h-11 inline-flex items-center gap-2 px-4 rounded-xl bg-white border border-rose-300 text-rose-900 text-xs font-bold cursor-pointer hover:bg-rose-100"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Try again
                </button>
              </div>
            </div>
          )}
          {groups && !loading && <GroupWeeks groups={groups} hiddenCaption={hiddenCaption} />}
        </div>
      )}
    </section>
  );
}

function CampusWeeks({ trend, hiddenCaption, minCohort }: { trend: MoodTrend; hiddenCaption: string; minCohort: number }) {
  if (!anyMoodShown(trend.weeks)) {
    return (
      <p className="text-sm font-semibold text-slate-600">
        Hidden: fewer than {minCohort} students checked in during each of the last {trend.weeks.length} weeks. Weeks appear
        here once enough students check in.
      </p>
    );
  }
  const bandLabel = (id: string) => trend.bands.find((b) => b.id === id)?.label ?? id;
  const shown = trend.weeks.filter((w) => !w.hidden);
  return (
    <div className="space-y-3">
      <MoodChart weeks={trend.weeks} />
      <p className="text-xs text-slate-600 font-semibold">
        {shown.length === trend.weeks.length
          ? `All ${trend.weeks.length} weeks are shown.`
          : `${shown.length} of ${trend.weeks.length} weeks are shown; the others had fewer than ${minCohort} students.`}
      </p>
      <details data-print-open open>
        <summary className="min-h-11 flex items-center text-xs font-bold text-teal-800 cursor-pointer select-none">
          Weekly figures
        </summary>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Weekly mood figures">
          <table className="w-full text-left text-xs mt-2 min-w-[36rem]">
            <caption className="sr-only">Campus mood per week, newest first</caption>
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <th scope="col" className="py-2 pr-3 font-bold">Week</th>
                <th scope="col" className="py-2 pr-3 font-bold text-right">Students</th>
                <th scope="col" className="py-2 pr-3 font-bold text-right">Average mood</th>
                {trend.bands.map((b) => (
                  <th key={b.id} scope="col" className="py-2 pr-3 font-bold text-right">{b.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...trend.weeks].reverse().map((w) => (
                <tr key={w.weekStart} className="border-b border-slate-100 text-slate-800 align-top">
                  <th scope="row" className="py-1.5 pr-3 font-semibold">{weekLabel(w)}</th>
                  {w.hidden ? (
                    <td colSpan={2 + trend.bands.length} className="py-1.5 text-slate-600 font-semibold">{hiddenCaption}</td>
                  ) : (
                    <>
                      <td className="py-1.5 pr-3 text-right tabular-nums font-semibold">{w.students === null ? hiddenCaption : formatCount(w.students)}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums font-semibold">{w.averageRating === null ? hiddenCaption : ratingText(w.averageRating)}</td>
                      {trend.bands.map((b) => {
                        const share = w.bands?.find((x) => x.id === b.id)?.share ?? null;
                        return (
                          <td key={b.id} className="py-1.5 pr-3 text-right tabular-nums font-semibold" aria-label={`${bandLabel(b.id)}: ${share === null ? hiddenCaption : `${share}%`}`}>
                            {share === null ? <span className="text-slate-600">{hiddenCaption}</span> : `${share}%`}
                          </td>
                        );
                      })}
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Average mood per week as bars; a hidden week is an empty dashed slot. The table is the full record. */
function MoodChart({ weeks }: { weeks: MoodWeek[] }) {
  return (
    <div className="space-y-2">
      <div
        role="img"
        aria-label={`Bar chart of the average mood for the last ${weeks.length} weeks, on a scale of 1 to 5. Hidden weeks are empty. The table below lists every week.`}
        className="flex items-end gap-1 sm:gap-1.5 h-36 border-b border-slate-300"
      >
        {weeks.map((w) => {
          const height = w.averageRating === null ? 0 : Math.max(4, Math.round(((w.averageRating - 1) / 4) * 100));
          return (
            <div key={w.weekStart} className="flex-1 h-full flex flex-col justify-end items-center min-w-0" title={`${weekLabel(w)}: ${w.averageRating === null ? 'hidden' : ratingText(w.averageRating)}`}>
              {w.averageRating === null ? (
                <div className="w-full max-w-10 h-1/3 rounded-t border border-dashed border-slate-300" />
              ) : (
                <div className="w-full max-w-10 rounded-t bg-teal-600" style={{ height: `${height}%` }} />
              )}
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[11px] font-semibold text-slate-600" aria-hidden="true">
        <span>{weekLabel(weeks[0], false)}</span>
        <span>{weekLabel(weeks[weeks.length - 1], false)}</span>
      </div>
    </div>
  );
}

function GroupWeeks({ groups, hiddenCaption }: { groups: GroupView; hiddenCaption: string }) {
  const label = (key: string) => groupLabel(key, groups.notGivenKey);
  const weeks = groups.items[0]?.moodTrend ?? [];
  const anyWeek = groups.items.some((g) => anyMoodShown(g.moodTrend));
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-xs font-black text-slate-900">Students in each group</h3>
        <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs font-semibold text-slate-800">
          {groups.items.map((g) => (
            <li key={g.key} className="flex justify-between gap-3 border-b border-slate-100 py-1">
              <span>{label(g.key)}</span>
              <span className={`tabular-nums text-right ${g.students === null ? 'text-slate-600' : ''}`}>
                {g.students === null ? hiddenCaption : formatCount(g.students)}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {anyWeek ? (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Average mood per week and group">
          <table className="text-left text-xs min-w-full">
            <caption className="text-left text-xs font-black text-slate-900 pb-2">Average mood per week (out of 5), newest first</caption>
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <th scope="col" className="py-2 pr-3 font-bold whitespace-nowrap">Week</th>
                {groups.items.map((g) => (
                  <th key={g.key} scope="col" className="py-2 pr-3 font-bold min-w-28">{label(g.key)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...weeks].reverse().map((w) => (
                <tr key={w.weekStart} className="border-b border-slate-100 text-slate-800 align-top">
                  <th scope="row" className="py-1.5 pr-3 font-semibold whitespace-nowrap">{weekLabel(w)}</th>
                  {groups.items.map((g) => {
                    const gw = g.moodTrend.find((x) => x.weekStart === w.weekStart);
                    const hidden = !gw || gw.hidden || gw.averageRating === null;
                    return (
                      <td key={g.key} className={`py-1.5 pr-3 font-semibold ${hidden ? 'text-slate-600' : 'tabular-nums'}`}>
                        {hidden ? hiddenCaption : `${gw!.averageRating!.toFixed(1)}${gw!.students !== null ? ` (${formatCount(gw!.students)} students)` : ''}`}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm font-semibold text-slate-600">
          Every group's weeks are hidden for now: each had fewer than 10 students who checked in, or showing it would let a
          smaller group be worked out. They appear here once more students check in.
        </p>
      )}
      <p className="text-xs text-slate-600 font-semibold leading-relaxed">
        Mood bands are shown for the whole campus only, never split by group. A group is also hidden when showing it would let
        a smaller group be worked out by subtraction.
      </p>
    </div>
  );
}
