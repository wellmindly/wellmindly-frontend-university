import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, Printer, RefreshCw, Shield } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import type { UniversityMetrics } from '../types';
import { activityPeriods, formatCount, freshnessNote, glanceSentences, METRIC_EXPLANATIONS, quizReading } from '../lib/metrics';
import { MoodTrends } from './MoodTrends';

/**
 * Campus Overview: the one page of live figures. Everything here is read from
 * `GET /university/metrics` as sent. Rules (see CLAUDE.md, Data-protection):
 *  - null means "hidden, fewer than 10 students", never zero;
 *  - when `suppressed` is true nothing but the notice is shown (no digits besides the threshold);
 *  - no per-student field is ever read, even if the API sends one.
 */

const EM_DASH = '—';
const HIDDEN = 'Hidden';
/** How many periods the chart draws; the table underneath lists all of them. */
const CHART_PERIODS = 12;

interface Props {
  metrics: UniversityMetrics | null;
  loading: boolean;
  error: string | null;
  /** When the figures on screen were fetched. */
  loadedAt: Date | null;
  onRetry: () => void;
  /** Printed at the top of the page so a printed copy says whose figures these are. */
  campusName: string;
}

export function CampusOverview({ metrics, loading, error, loadedAt, onRetry, campusName }: Props) {
  // A printed copy must carry every explanation, so collapsed sections open for printing
  // and close again afterwards.
  useEffect(() => {
    const opened: HTMLDetailsElement[] = [];
    const before = () => {
      document.querySelectorAll<HTMLDetailsElement>('[data-print-open]:not([open])').forEach((d) => {
        d.open = true;
        opened.push(d);
      });
    };
    const after = () => {
      opened.splice(0).forEach((d) => (d.open = false));
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);

  if (loading && !metrics) return <OverviewSkeleton />;

  if (error || !metrics) {
    return (
      <div role="alert" className="bg-rose-50 border border-rose-200 rounded-2xl px-5 py-5 flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-3">
          <div>
            <p className="text-sm font-black text-rose-900">Campus figures could not be loaded</p>
            <p className="text-xs font-semibold text-rose-800 mt-1 leading-relaxed">
              {sentence(error || 'Campus figures are unavailable right now')} Nothing is wrong with your students' data;
              the figures could not be fetched just now. Try again in a moment.
            </p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            disabled={loading}
            className="min-h-11 inline-flex items-center gap-2 px-4 rounded-xl bg-white border border-rose-300 text-rose-900 text-xs font-bold cursor-pointer hover:bg-rose-100 disabled:opacity-60 disabled:cursor-wait"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            {loading ? 'Trying again…' : 'Try again'}
          </button>
        </div>
      </div>
    );
  }

  const minCohort = metrics.minCohortSize ?? 10;
  const noStudents = metrics.totalStudents === 0;

  if (metrics.suppressed === true) {
    return (
      <div className="space-y-6">
        <div role="status" className="bg-white border border-slate-200 rounded-2xl px-5 py-5 flex items-start gap-3 shadow-sm">
          <Shield className="h-5 w-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="text-sm font-black text-slate-900">
              {noStudents
                ? 'No students are affiliated with your campus yet.'
                : `Hidden: fewer than ${minCohort} students have completed an assessment.`}
            </p>
            <p className="text-xs font-semibold text-slate-600 mt-1.5 leading-relaxed">
              {noStudents
                ? 'Figures appear here once students who sign up with your campus email start using WellMindly.'
                : `To protect individual students, this page stays empty until at least ${minCohort} students have completed an assessment. With fewer, a figure could describe one person. Nothing is wrong: figures appear here automatically once enough students take part.`}
            </p>
          </div>
        </div>
        {!noStudents && <MoodTrends trend={metrics.moodTrend} minCohort={minCohort} />}
        <ProtectionNote minCohort={minCohort} open />
      </div>
    );
  }

  // Coverage of a zero-student campus is undefined, not 0%.
  const coverage = noStudents ? undefined : metrics.participationRate;
  const participating = metrics.participatingStudents;
  const coverageHidden = coverage === null || participating === null;
  const quizzes = [...(metrics.quizMetrics ?? [])].sort((a, b) => b.totalSubmissions - a.totalSubmissions);
  const periods = activityPeriods(metrics.submissionTrend ?? []);
  const anyHidden = metrics.totalStudents === null || coverageHidden || metrics.totalSubmissions === null;

  const hiddenCaption = `Hidden: fewer than ${minCohort} students`;
  const freshness = freshnessNote(metrics);
  const num = (v: number | null | undefined) => (v === null ? HIDDEN : typeof v === 'number' ? formatCount(v) : EM_DASH);

  return (
    <div className="space-y-6">
      <p className="hidden print:block text-sm font-bold text-slate-900">
        {campusName} · Campus Overview · printed{' '}
        {new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} · anonymous aggregates of{' '}
        {minCohort} or more students
      </p>
      <p className="text-xs font-semibold text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
        {freshness ? (
          <span data-testid="freshness">{freshness.charAt(0).toUpperCase() + freshness.slice(1)}</span>
        ) : (
          loadedAt && (
            <span data-testid="freshness">
              Figures as of{' '}
              {loadedAt.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </span>
          )
        )}
        <button
          type="button"
          onClick={onRetry}
          disabled={loading}
          className="print:hidden min-h-11 inline-flex items-center gap-1.5 text-teal-800 font-bold bg-transparent border-none cursor-pointer p-0 hover:underline disabled:opacity-60 disabled:cursor-wait"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="print:hidden min-h-11 inline-flex items-center gap-1.5 text-teal-800 font-bold bg-transparent border-none cursor-pointer p-0 hover:underline"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Print or save as PDF
        </button>
      </p>

      <Summary metrics={metrics} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatTile
          label="Enrolled Students"
          value={num(metrics.totalStudents)}
          caption={metrics.totalStudents === null ? hiddenCaption : 'Signed up with your campus email'}
          explain={METRIC_EXPLANATIONS.enrolled}
        />
        <StatTile
          label="Cohort Coverage"
          value={coverage === null ? HIDDEN : typeof coverage === 'number' ? `${coverage}%` : EM_DASH}
          accent
          caption={
            noStudents
              ? 'No students enrolled yet'
              : coverageHidden
                ? 'Hidden: could reveal a group under ten'
                : `${num(participating)} have completed at least one`
          }
          explain={METRIC_EXPLANATIONS.coverage}
        />
        <StatTile
          label="Assessments Completed"
          value={num(metrics.totalSubmissions)}
          caption={metrics.totalSubmissions === null ? hiddenCaption : 'All time, all assessments'}
          explain={METRIC_EXPLANATIONS.completed}
        />
        <StatTile
          label="Assessments In Use"
          value={formatCount(quizzes.length)}
          caption={`Each taken by ${minCohort} or more students`}
          explain={METRIC_EXPLANATIONS.inUse}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <section aria-labelledby="activity-heading" className="xl:col-span-3 bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-4 break-inside-avoid">
          <div>
            <h2 id="activity-heading" className="text-sm font-black text-slate-900">Assessments completed over time</h2>
            <p className="text-xs text-slate-600 font-semibold mt-1 leading-relaxed">
              Counts of completed assessments, not scores. Each bar is one week, or several quiet weeks merged so that every
              bar covers at least {minCohort} students. Striped bars cover more than one week.
            </p>
          </div>
          <ActivityChart periods={periods} />
        </section>

        <section aria-labelledby="participation-heading" className="xl:col-span-2 bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-4 break-inside-avoid">
          <div>
            <h2 id="participation-heading" className="text-sm font-black text-slate-900">Assessment Participation</h2>
            <p className="text-xs text-slate-600 font-semibold mt-1 leading-relaxed">
              How often each assessment has been completed, with the average score where it is on the assessment's own scale.
              Assessments taken by fewer than {minCohort} students are not listed.
            </p>
          </div>
          <ParticipationList quizzes={quizzes} totalSubmissions={metrics.totalSubmissions} minCohort={minCohort} />
        </section>
      </div>

      <MoodTrends trend={metrics.moodTrend} minCohort={minCohort} />

      <NextSteps
        coverage={coverageHidden ? null : coverage ?? null}
        anyHidden={anyHidden}
        hasActivity={periods.length > 0}
        minCohort={minCohort}
      />

      <ProtectionNote minCohort={minCohort} open={anyHidden} />
    </div>
  );
}

function Summary({ metrics }: { metrics: UniversityMetrics }) {
  const sentences = glanceSentences(metrics);
  if (sentences.length === 0) return null;

  return (
    <section aria-labelledby="summary-heading" className="bg-teal-50/60 border border-teal-200 rounded-2xl px-5 py-4 break-inside-avoid">
      <h2 id="summary-heading" className="text-xs font-black text-teal-900 uppercase tracking-wider">At a glance</h2>
      <ul className="mt-2 space-y-1.5 text-sm text-slate-800 font-medium leading-relaxed list-disc pl-5 marker:text-teal-600">
        {sentences.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    </section>
  );
}

function StatTile({
  label,
  value,
  caption,
  explain,
  accent,
}: {
  label: string;
  value: string;
  caption: string;
  explain: string;
  accent?: boolean;
}) {
  // The label is a direct child of the tile: the e2e suite reads a tile as the label's parent.
  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm flex flex-col break-inside-avoid">
      <h3 className="text-[11px] font-black text-slate-600 uppercase tracking-wider leading-snug">{label}</h3>
      <p className={`text-2xl sm:text-3xl font-black mt-2 ${accent ? 'text-teal-700' : 'text-slate-900'}`}>{value}</p>
      <p className="text-xs text-slate-700 font-bold mt-1 leading-snug">{caption}</p>
      <p className="text-xs text-slate-600 font-medium mt-2 pt-2 border-t border-slate-100 leading-snug">{explain}</p>
    </div>
  );
}

function ActivityChart({ periods }: { periods: ReturnType<typeof activityPeriods> }) {
  if (periods.length === 0) {
    return <p className="text-sm font-semibold text-slate-600">No completed assessments yet.</p>;
  }
  const shown = periods.slice(-CHART_PERIODS);
  const peak = shown.reduce((m, p) => Math.max(m, p.count), 0);
  const last = shown[shown.length - 1];
  const peakIndex = shown.findIndex((p) => p.count === peak);

  return (
    <div className="space-y-3">
      <div
        role="img"
        aria-label={`Bar chart of completed assessments for the ${shown.length === 1 ? 'latest period' : `latest ${shown.length} periods`}. The table below lists every period.`}
        className="flex items-end gap-1 sm:gap-1.5 h-44 border-b border-slate-300 pt-6"
      >
        {shown.map((p, i) => {
          const height = peak > 0 ? Math.max(2, Math.round((p.count / peak) * 100)) : 0;
          const merged = p.weeks !== null && p.weeks > 1;
          const labelled = i === shown.length - 1 || i === peakIndex;
          return (
            <div key={p.start} className="group relative flex-1 h-full flex flex-col justify-end items-center min-w-0">
              {labelled && (
                <span className="text-[11px] font-bold text-slate-800 mb-1 tabular-nums">{formatCount(p.count)}</span>
              )}
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: `${height}%` }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
                className={`w-full max-w-10 rounded-t ${merged ? 'bg-[repeating-linear-gradient(135deg,var(--color-teal-700)_0_5px,var(--color-teal-300)_5px_8px)] ring-1 ring-inset ring-teal-700' : 'bg-teal-600'}`}
                style={{ maxHeight: labelled ? 'calc(100% - 1.25rem)' : '100%' }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-full mb-1 z-10 hidden group-hover:block whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white shadow"
              >
                {p.label}: {formatCount(p.count)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[11px] font-semibold text-slate-600" aria-hidden="true">
        <span>{shown[0].shortLabel}</span>
        {shown.length > 1 && <span>{last.shortLabel}</span>}
      </div>
      {periods.length > CHART_PERIODS && (
        <p className="text-xs text-slate-600 font-semibold">
          The chart shows the latest {CHART_PERIODS} periods. The table lists all {formatCount(periods.length)}.
        </p>
      )}
      <details data-print-open>
        <summary className="min-h-11 flex items-center text-xs font-bold text-teal-800 cursor-pointer select-none">
          Show as a table
        </summary>
        <table className="w-full text-left text-xs mt-2">
          <caption className="sr-only">Completed assessments per period</caption>
          <thead>
            <tr className="border-b border-slate-200 text-slate-600">
              <th scope="col" className="py-2 font-bold">Period</th>
              <th scope="col" className="py-2 font-bold text-right">Completed</th>
            </tr>
          </thead>
          <tbody>
            {[...periods].reverse().map((p) => (
              <tr key={p.start} className="border-b border-slate-100 text-slate-800">
                <td className="py-1.5 font-semibold">{p.label}</td>
                <td className="py-1.5 text-right tabular-nums font-semibold">{formatCount(p.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function ParticipationList({
  quizzes,
  totalSubmissions,
  minCohort,
}: {
  quizzes: UniversityMetrics['quizMetrics'];
  totalSubmissions: number | null;
  minCohort: number;
}) {
  if (quizzes.length === 0) {
    return (
      <p className="text-sm font-semibold text-slate-600">
        {(totalSubmissions ?? 0) > 0
          ? `Hidden: no single assessment has been taken by ${minCohort} or more students yet.`
          : 'No assessments have been completed by this cohort yet.'}
      </p>
    );
  }
  const top = quizzes.reduce((m, q) => Math.max(m, q.totalSubmissions), 0);
  return (
    <ul className="space-y-4">
      {quizzes.map((q) => {
        const r = quizReading(q);
        const share = top > 0 ? Math.round((q.totalSubmissions / top) * 100) : 0;
        const spoken = `${q.title}: ${r.submissions}${r.mean ? `, ${r.mean.toLowerCase()}` : ''}`;
        return (
          <li key={q.quizId} className="space-y-1.5 break-inside-avoid">
            <div className="flex items-baseline justify-between gap-3 text-xs font-bold text-slate-800">
              <span className="min-w-0">{q.title}</span>
              <span className="shrink-0 text-right text-slate-700 tabular-nums">
                {r.submissions}
                {r.mean && <span className="block text-[11px] font-semibold text-slate-600">{r.mean}</span>}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`${q.title}: submissions compared with the most-taken assessment`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={share}
              aria-valuetext={spoken}
              className="w-full bg-slate-100 h-2 rounded-full overflow-hidden"
            >
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${share}%` }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
                className="h-full bg-teal-600 rounded-full"
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function NextSteps({
  coverage,
  anyHidden,
  hasActivity,
  minCohort,
}: {
  coverage: number | null;
  anyHidden: boolean;
  hasActivity: boolean;
  minCohort: number;
}) {
  const steps: ReactNode[] = [];
  if (typeof coverage === 'number' && coverage < 50) {
    steps.push(
      'Fewer than half of enrolled students have tried an assessment. Mentioning WellMindly in orientation, advisor or tutor emails, or exam-period messages is the most direct way to raise coverage.',
    );
  }
  if (!hasActivity) {
    steps.push('No assessments have been completed yet. Let students know the service is available and anonymous to your staff.');
  }
  if (anyHidden) {
    steps.push(`Some figures are hidden because they would describe fewer than ${minCohort} students. They appear on their own as more students take part.`);
  }
  steps.push('To brief leadership, download the live report from Reports or print this page. Both contain only the live figures shown here.');

  return (
    <section aria-labelledby="next-heading" className="print:hidden bg-white rounded-2xl border border-slate-200 shadow-sm px-5 py-4">
      <h2 id="next-heading" className="text-sm font-black text-slate-900 flex items-center gap-2">
        <CheckCircle2 className="h-4 w-4 text-teal-700" aria-hidden="true" /> Suggested next steps
      </h2>
      <ul className="mt-2 space-y-1.5 text-xs text-slate-700 font-semibold leading-relaxed list-disc pl-5">
        {steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
    </section>
  );
}

/** Plain-language explanation of every way a figure can be hidden. No figures, only the threshold. */
function ProtectionNote({ minCohort, open }: { minCohort: number; open: boolean }) {
  return (
    <details open={open} data-print-open className="bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 break-inside-avoid">
      <summary className="min-h-11 flex items-center gap-2 text-sm font-black text-slate-900 cursor-pointer select-none">
        <Info className="h-4 w-4 text-teal-700" aria-hidden="true" /> Why some figures are hidden
      </summary>
      <ul className="mt-1 mb-2 space-y-1.5 text-xs text-slate-700 font-semibold leading-relaxed list-disc pl-5">
        <li>Every figure on this page describes at least {minCohort} students. A figure about fewer could point to one person, so it is hidden.</li>
        <li>"Hidden" means held back, not zero. It changes to a number once enough students take part.</li>
        <li>A figure is also hidden when it could be worked out by subtracting two others and would then describe fewer than {minCohort} students.</li>
        <li>Quiet weeks are merged with the following weeks until the period covers at least {minCohort} students.</li>
        <li>Mood trends show complete weeks only. A week, a group or a mood band with fewer than {minCohort} students is hidden, and mood bands are never split by year or faculty.</li>
        <li>Your staff never see names, emails, individual answers, check-ins or chat messages.</li>
      </ul>
    </details>
  );
}

function OverviewSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-6">
      <p className="sr-only">Loading campus figures…</p>
      <div className="h-20 rounded-2xl bg-slate-100 animate-pulse" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-36 rounded-2xl bg-slate-100 animate-pulse" />
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className="xl:col-span-3 h-72 rounded-3xl bg-slate-100 animate-pulse" />
        <div className="xl:col-span-2 h-72 rounded-3xl bg-slate-100 animate-pulse" />
      </div>
    </div>
  );
}

/** The API's message as a sentence: "Server error" read as "Server error Nothing is wrong…". */
function sentence(text: string): string {
  const t = text.trim();
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}
