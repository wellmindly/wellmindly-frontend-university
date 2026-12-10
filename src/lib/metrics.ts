import type { UniversityMetrics, UniversityQuizMetric } from '../types';

/**
 * Pure helpers that turn `GET /university/metrics` into what the Campus Overview and the
 * live PDF show. They only re-label and re-order what the API sends: nothing here derives
 * a figure the API withheld, and nothing describes fewer students than the API allowed.
 */

/** Separators everywhere ("1,200", not "1200"). */
export const formatCount = (n: number): string => n.toLocaleString();

/** "3 Mar 2026" in the viewer's locale, read as a UTC calendar date (the API sends Mondays, UTC). */
export function formatDay(iso: string, withYear = false): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
}

const DAY_MS = 86_400_000;
const addDays = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/**
 * One bar of the activity chart. The API merges quiet weeks forward until each bucket
 * covers at least 10 students, so a bucket can span several weeks. Every bucket but the
 * last ends the day before the next one starts; the last runs from its start to the most
 * recent submission, which the API does not send, so its end is unknown.
 */
export interface ActivityPeriod {
  start: string;
  /** Inclusive last day, or null for the latest period (open-ended). */
  end: string | null;
  /** Whole weeks covered, or null for the latest period. */
  weeks: number | null;
  count: number;
  /** Short axis label: "2 Mar". */
  shortLabel: string;
  /** Full label: "Week of 2 Mar 2026", "2 Mar – 15 Mar 2026, 2 weeks", "From 9 Mar 2026". */
  label: string;
}

export function activityPeriods(trend: UniversityMetrics['submissionTrend']): ActivityPeriod[] {
  const sorted = [...trend]
    .filter((p) => typeof p?.date === 'string' && Number.isFinite(p?.count))
    .sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((p, i) => {
    const next = sorted[i + 1];
    if (!next) {
      return {
        start: p.date,
        end: null,
        weeks: null,
        count: p.count,
        shortLabel: formatDay(p.date),
        label: `From ${formatDay(p.date, true)}`,
      };
    }
    const end = addDays(next.date, -1);
    const weeks = Math.max(1, Math.round((Date.parse(next.date) - Date.parse(p.date)) / (7 * DAY_MS)));
    return {
      start: p.date,
      end,
      weeks,
      count: p.count,
      shortLabel: formatDay(p.date),
      label:
        weeks === 1
          ? `Week of ${formatDay(p.date, true)}`
          : `${formatDay(p.date)} – ${formatDay(end, true)}, ${weeks} weeks`,
    };
  });
}

/**
 * Plain sentence comparing the latest period with the one before. Periods can differ in
 * length and the latest may still be in progress, so it states both counts with their
 * dates rather than calling a rise or a fall.
 */
export function latestActivitySentence(periods: ActivityPeriod[]): string | null {
  if (periods.length === 0) return null;
  const last = periods[periods.length - 1];
  const lastText = `${formatCount(last.count)} assessment${last.count === 1 ? '' : 's'} completed in the latest period (${last.label.replace(/^From/, 'from')})`;
  if (periods.length === 1) return `${lastText}.`;
  const prev = periods[periods.length - 2];
  return `${lastText}, compared with ${formatCount(prev.count)} in the period before (${prev.label.replace(/^Week of/, 'week of')}).`;
}

/**
 * Some instruments store scores on another scale from their own maximum (BUGS.md B-157),
 * so a mean is only quoted when it fits its maximum. Never rescaled. The screen and the PDF
 * both read this, so they always agree.
 */
export function quizReading(q: UniversityQuizMetric): { submissions: string; mean: string | null } {
  const comparable = q.maxScore > 0 && q.averageScore <= q.maxScore;
  return {
    submissions: `${formatCount(q.totalSubmissions)} submission${q.totalSubmissions === 1 ? '' : 's'}`,
    mean: comparable ? `Mean ${q.averageScore} of ${q.maxScore}` : null,
  };
}

/**
 * The newer API (wellmindly-backend #62) refreshes university figures once a day and rounds
 * them to the nearest 5. `asOf` is the start of the UTC day the figures stop at. Returns null
 * for an older API that does not send it, so callers fall back to the fetch time.
 */
export function freshnessNote(m: Pick<UniversityMetrics, 'asOf' | 'updateFrequency'>): string | null {
  if (typeof m.asOf !== 'string') return null;
  const t = Date.parse(m.asOf);
  if (!Number.isFinite(t)) return null;
  const lastDay = new Date(t - DAY_MS).toISOString().slice(0, 10);
  const daily = m.updateFrequency === 'daily' ? 'Updated daily · ' : '';
  return `${daily}figures rounded to the nearest 5 · includes activity up to ${formatDay(lastDay, true)} (UTC)`;
}

/** Plain-language meaning of each headline figure. Shown on screen and in the live PDF. */
export const METRIC_EXPLANATIONS = {
  enrolled: 'Students on WellMindly whose account is linked to your campus.',
  coverage: 'Share of enrolled students who have completed at least one assessment.',
  completed: 'Every completed assessment, counting repeats by the same student.',
  inUse: 'Assessments taken by fewer students are left out to protect them.',
} as const;

/**
 * "At a glance" sentences, built only from figures the API sent (a null is never filled in).
 * Campus Overview and the live PDF both use this, so they always say the same thing.
 */
export function glanceSentences(metrics: UniversityMetrics): string[] {
  const sentences: string[] = [];
  const enrolled = metrics.totalStudents;
  const coverageHidden = metrics.participationRate === null || metrics.participatingStudents === null;
  if (enrolled === 0) {
    sentences.push('No students are affiliated with your campus yet.');
  } else if (!coverageHidden && typeof metrics.participatingStudents === 'number' && typeof enrolled === 'number') {
    sentences.push(
      `${formatCount(metrics.participatingStudents)} of ${formatCount(enrolled)} enrolled students (${metrics.participationRate}%) have completed at least one assessment.`,
    );
  } else if (typeof enrolled === 'number') {
    sentences.push(`${formatCount(enrolled)} students are enrolled. How many have taken part is hidden to protect a small group.`);
  }
  if (typeof metrics.totalSubmissions === 'number' && metrics.totalSubmissions > 0) {
    const top = [...(metrics.quizMetrics ?? [])].sort((a, b) => b.totalSubmissions - a.totalSubmissions)[0];
    sentences.push(
      `Together they have completed ${formatCount(metrics.totalSubmissions)} assessments` +
        (top ? `; the most taken is ${top.title} (${formatCount(top.totalSubmissions)}).` : '.'),
    );
  }
  const latest = latestActivitySentence(activityPeriods(metrics.submissionTrend ?? []));
  if (latest) sentences.push(latest.charAt(0).toUpperCase() + latest.slice(1));
  return sentences;
}
