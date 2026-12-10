import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Lightbulb, ShieldAlert } from 'lucide-react';
import { PREVIEW_ITEMS, SAMPLE_BANNER, type PreviewId } from '../lib/previews';

/* ============================================================================
   Previews: four sample report pages used as a sales demo.

   EVERY NUMBER IN THIS FILE IS INVENTED. None of it comes from the API and none
   of it may ever be presented as a campus's data. Rules (CLAUDE.md, owner
   decision on the Previews):
     - each page carries the sticky "Sample data — not your students" banner;
     - the example campus is fictional ("Example University"), and wording is
       region-neutral: no currency, no country, no term system, no legal claims
       (no FERPA, HIPAA or GDPR compliance statements);
     - support staff are "counselors", never "coaches";
     - nothing here reads `metrics`, so live figures can never leak in.
   ========================================================================= */

interface Props {
  open: PreviewId | null;
  onOpen: (id: PreviewId) => void;
  onBack: () => void;
  /** The card to focus when returning to the index. */
  returnFocusTo: PreviewId | null;
  focusOnMount: (el: HTMLElement | null) => void;
}

export function Previews({ open, onOpen, onBack, returnFocusTo, focusOnMount }: Props) {
  if (!open)
    return (
      <>
        <PrintSampleFooter />
        <PreviewIndex onOpen={onOpen} returnFocusTo={returnFocusTo} focusOnMount={focusOnMount} />
      </>
    );
  const index = PREVIEW_ITEMS.findIndex((p) => p.id === open);
  const item = PREVIEW_ITEMS[index];
  const next = PREVIEW_ITEMS[index + 1];
  return (
    <div className="space-y-5 print:pb-10">
      <PrintSampleFooter />
      <button
        type="button"
        ref={focusOnMount}
        onClick={onBack}
        className="print:hidden min-h-11 inline-flex items-center gap-2 text-xs font-bold text-teal-800 hover:underline bg-transparent border-none cursor-pointer p-0"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All previews
      </button>
      <SampleBanner>
        Every figure on this page is invented for a fictional campus to show the report format. {item.needs} Your live figures
        are on Campus Overview.
      </SampleBanner>
      <p className="text-xs font-bold text-slate-600">
        Step {index + 1} of {PREVIEW_ITEMS.length} · {item.question}
      </p>
      <Explainer shows={item.shows} action={item.action} />
      {open === 'engagement' && <EngagementView />}
      {open === 'landscape' && <LandscapeView />}
      {open === 'warning' && <EarlyWarningView />}
      {open === 'outcomes' && <OutcomesView />}
      {next && (
        <div className="flex justify-end print:hidden">
          <button
            type="button"
            onClick={() => onOpen(next.id)}
            className="min-h-11 inline-flex items-center gap-2 px-4 rounded-xl bg-white border border-slate-300 text-slate-800 text-xs font-bold cursor-pointer hover:bg-slate-50"
          >
            Next: {next.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Printed on every page of a printed preview: Chrome and Firefox repeat `position: fixed`
 * elements on each printed page, so a printout can never lose the sample marking.
 */
function PrintSampleFooter() {
  return (
    <p
      data-testid="print-sample-footer"
      className="hidden print:block fixed bottom-0 inset-x-0 border-t-2 border-amber-400 bg-amber-50 px-4 py-1.5 text-center text-xs font-black text-amber-900"
    >
      {SAMPLE_BANNER} · every figure is invented for a fictional campus
    </p>
  );
}

function SampleBanner({ children, sticky = true }: { children: ReactNode; sticky?: boolean }) {
  // On phones only the title line stays pinned, so the banner never covers a third of the screen;
  // the explanation follows it in the page.
  return (
    <>
      <div
        role="note"
        className={`${sticky ? 'sticky top-[4.5rem] z-20 print:static' : ''} bg-amber-50 border-2 border-amber-400 rounded-2xl px-4 sm:px-5 py-3 flex items-start gap-3 shadow-sm`}
      >
        <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="text-sm font-black text-amber-900">{SAMPLE_BANNER}</p>
          <p className={`${sticky ? 'hidden sm:block' : ''} text-xs font-semibold text-amber-900 mt-1 leading-relaxed`}>{children}</p>
        </div>
      </div>
      {sticky && <p className="sm:hidden text-xs font-semibold text-amber-900 leading-relaxed px-1">{children}</p>}
    </>
  );
}

function Explainer({ shows, action }: { shows: string; action: string }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3">
        <p className="text-[11px] font-black uppercase tracking-wider text-slate-600">What this shows</p>
        <p className="text-sm text-slate-800 font-medium mt-1 leading-relaxed">{shows}</p>
      </div>
      <div className="bg-teal-50/60 border border-teal-200 rounded-2xl px-4 py-3">
        <p className="text-[11px] font-black uppercase tracking-wider text-teal-900">What you would do with it</p>
        <p className="text-sm text-slate-800 font-medium mt-1 leading-relaxed">{action}</p>
      </div>
    </div>
  );
}

function PreviewIndex({
  onOpen,
  returnFocusTo,
  focusOnMount,
}: {
  onOpen: (id: PreviewId) => void;
  returnFocusTo: PreviewId | null;
  focusOnMount: (el: HTMLElement | null) => void;
}) {
  return (
    <div className="space-y-6">
      <SampleBanner sticky={false}>
        These four pages show reports WellMindly is working towards, using a fictional campus. Their numbers are invented
        examples. Your live figures are on Campus Overview.
      </SampleBanner>
      <p className="text-sm text-slate-700 font-medium leading-relaxed max-w-3xl">
        Walk through them in order: each answers one question a student-support lead asks, says what it would show and what
        you would do with it.
      </p>
      <ol className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        {PREVIEW_ITEMS.map((item, i) => {
          const Icon = item.icon;
          return (
            <li key={item.id}>
              <button
                type="button"
                ref={returnFocusTo === item.id ? focusOnMount : undefined}
                onClick={() => onOpen(item.id)}
                className="w-full h-full min-h-11 text-left bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-teal-300 transition cursor-pointer flex items-start gap-4"
              >
                <span className="relative h-10 w-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span
                    aria-hidden="true"
                    className="absolute -top-2 -left-2 h-5 w-5 rounded-full bg-slate-900 text-white text-[11px] font-black flex items-center justify-center"
                  >
                    {i + 1}
                  </span>
                </span>
                <span className="min-w-0 space-y-1.5">
                  <span className="block text-sm font-black text-slate-900">{item.label}</span>
                  <span className="block text-xs font-bold text-teal-800">{item.question}</span>
                  <span className="block text-xs font-semibold text-slate-600">{item.blurb}</span>
                  <span className="inline-flex text-[10px] font-black uppercase tracking-wider text-amber-900 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded-md">
                    {SAMPLE_BANNER}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ---------- building blocks (sample pages only) ---------- */

function Card({ title, caption, children }: { title: string; caption: string; children: ReactNode }) {
  return (
    <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-black text-slate-900">{title}</h2>
          <p className="text-xs text-slate-600 font-semibold mt-1">{caption}</p>
        </div>
        <span className="shrink-0 text-[10px] font-black uppercase tracking-wider text-amber-900 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded-md">
          Example
        </span>
      </div>
      {children}
    </section>
  );
}

function Bar({ label, value, tone = 'teal', right }: { label: string; value: number; tone?: 'teal' | 'amber' | 'rose' | 'slate'; right?: string }) {
  const color = { teal: 'bg-teal-600', amber: 'bg-amber-500', rose: 'bg-rose-500', slate: 'bg-slate-400' }[tone];
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between gap-3 text-xs font-bold text-slate-800">
        <span>{label}</span>
        <span className="text-slate-600 shrink-0">{right ?? `${value}%`}</span>
      </div>
      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className={`h-full rounded-full ${color}`}
        />
      </div>
    </div>
  );
}

function Tile({ label, value, caption }: { label: string; value: string; caption: string }) {
  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm">
      <div className="text-[11px] font-black text-slate-600 uppercase tracking-wider mb-2">{label}</div>
      <div className="text-2xl sm:text-3xl font-black text-slate-900">{value}</div>
      <div className="text-xs text-slate-600 font-semibold mt-1">{caption}</div>
    </div>
  );
}

/* ---------- 1. Engagement & Coverage ---------- */

const ENGAGEMENT_SERIES = {
  term: { label: 'This term', values: [35, 42, 58, 65, 82, 74, 88] },
  previous: { label: 'Last term', values: [30, 38, 49, 55, 61, 58, 66] },
} as const;
const WEEKS = ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6', 'Wk 7'];

function EngagementView() {
  const [series, setSeries] = useState<keyof typeof ENGAGEMENT_SERIES>('term');
  const data = ENGAGEMENT_SERIES[series].values;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Tile label="Visits per term" value="3.4" caption="Average per active student" />
        <Tile label="Welcome-week coverage" value="72%" caption="New students active in their first week" />
        <Tile label="Pre-exam coverage" value="58%" caption="Students active in the two weeks before exams" />
        <Tile label="Returning students" value="46%" caption="Active students who came back 3 or more times" />
      </div>
      <Card title="Active students by week of term" caption="Share of registered students active each week, fictional campus">
        <div role="group" aria-label="Choose a term" className="inline-flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-xl p-1">
          {(Object.keys(ENGAGEMENT_SERIES) as (keyof typeof ENGAGEMENT_SERIES)[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={series === k}
              onClick={() => setSeries(k)}
              className={`min-h-11 px-3 text-xs font-bold rounded-lg cursor-pointer border-none ${
                series === k ? 'bg-white text-teal-800 shadow-sm' : 'bg-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {ENGAGEMENT_SERIES[k].label}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2 sm:gap-3 h-56 border-b border-slate-300 pt-6">
          {data.map((v, i) => (
            <div key={WEEKS[i]} className="flex-1 h-full flex flex-col justify-end items-center gap-1 min-w-0">
              <span className="text-[11px] font-bold text-slate-700 tabular-nums">{v}%</span>
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: `calc(${v}% - 1.25rem)` }}
                transition={{ duration: 0.5, ease: 'easeOut' }}
                className="w-full max-w-12 rounded-t bg-teal-600"
              />
            </div>
          ))}
        </div>
        <div className="flex gap-2 sm:gap-3 text-[11px] font-semibold text-slate-600" aria-hidden="true">
          {WEEKS.map((w) => (
            <span key={w} className="flex-1 text-center">{w}</span>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ---------- 2. Emotional Landscape ---------- */

function LandscapeView() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card title="Most-raised themes" caption="Share of check-ins where students picked each theme themselves, fictional campus">
        <div className="space-y-4">
          <Bar label="Academic pressure" value={88} />
          <Bar label="Loneliness and belonging" value={64} />
          <Bar label="Uncertainty about the future" value={57} />
          <Bar label="Sleep and exhaustion" value={49} />
        </div>
      </Card>
      <Card title="Peak pressure weeks" caption="Weeks with the highest share of heavy check-ins, fictional campus">
        <div className="space-y-4">
          <Bar label="Week 10 of term (before exams)" value={91} tone="rose" right="Highest" />
          <Bar label="Exam period" value={76} tone="amber" right="High" />
          <Bar label="Week 6 of term (project deadlines)" value={61} tone="amber" right="Raised" />
        </div>
      </Card>
    </div>
  );
}

/* ---------- 3. Early Warning ---------- */

const WARNINGS = [
  { group: 'Third-year students, Engineering', size: '340 students', signal: 'Stress rising', tone: 'rose', trend: '▲ 24% over 2 weeks', act: 'Offer counselor drop-ins and a study-skills session before exams' },
  { group: 'First-year undergraduates', size: '2,150 students', signal: 'Belonging falling', tone: 'amber', trend: '▼ 11% over 3 weeks', act: 'Run peer-connection events and promote TalkMindly group rooms' },
  { group: 'Doctoral researchers', size: '410 students', signal: 'Exhaustion rising', tone: 'amber', trend: '▲ 9% over 4 weeks', act: 'Share supervisor guidance on workload and signpost counselor time' },
] as const;

function EarlyWarningView() {
  return (
    <Card title="Groups to look at" caption="Groups of 10 or more students whose signals moved most, fictional campus">
      <ul className="md:hidden divide-y divide-slate-100">
        {WARNINGS.map((w) => (
          <li key={w.group} className="py-3 space-y-1.5">
            <div className="flex items-start justify-between gap-3">
              <span>
                <span className="block text-sm font-bold text-slate-900">{w.group}</span>
                <span className="block text-[11px] font-semibold text-slate-600">{w.size}</span>
              </span>
              <span
                className={`shrink-0 inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                  w.tone === 'rose' ? 'bg-rose-50 text-rose-800 border-rose-200' : 'bg-amber-50 text-amber-900 border-amber-200'
                }`}
              >
                {w.signal}
              </span>
            </div>
            <p className="text-xs font-bold text-slate-800">{w.trend}</p>
            <p className="text-xs font-medium text-slate-700">{w.act}</p>
          </li>
        ))}
      </ul>
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
              <th scope="col" className="p-3">Group</th>
              <th scope="col" className="p-3">Signal</th>
              <th scope="col" className="p-3">Change</th>
              <th scope="col" className="p-3">Suggested response</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
            {WARNINGS.map((w) => (
              <tr key={w.group}>
                <td className="p-3">
                  <span className="block font-bold text-slate-900">{w.group}</span>
                  <span className="block text-[11px] text-slate-600">{w.size}</span>
                </td>
                <td className="p-3">
                  <span
                    className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                      w.tone === 'rose' ? 'bg-rose-50 text-rose-800 border-rose-200' : 'bg-amber-50 text-amber-900 border-amber-200'
                    }`}
                  >
                    {w.signal}
                  </span>
                </td>
                <td className="p-3 font-bold whitespace-nowrap">{w.trend}</td>
                <td className="p-3 text-slate-700">{w.act}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ---------- 4. Outcomes & ROI ---------- */

function OutcomesView() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card title="Students continuing to next term" caption="Users of WellMindly compared with non-users, fictional campus">
        <div className="space-y-4">
          <Bar label="Used WellMindly at least once" value={93} right="93% continued" />
          <Bar label="Did not use WellMindly" value={86} tone="slate" right="86% continued" />
        </div>
        <p className="text-xs text-slate-600 leading-relaxed font-medium">
          A comparison like this shows association, not cause. Producing it for your campus needs registration and withdrawal
          records shared with WellMindly.
        </p>
      </Card>
      <Card title="Fee income retained" caption="How the model works, with your own figures plugged in">
        <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900">
          <span className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">71 students who continued</span>
          <span aria-hidden="true">×</span>
          <span className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">your average annual fee</span>
          <span aria-hidden="true">=</span>
          <span className="px-3 py-2 rounded-xl bg-teal-50 border border-teal-200 text-teal-900">fee income retained</span>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed font-medium">
          71 is an example count of extra students who continued, on a fictional campus. The result is in your own currency
          and depends on your fees and your retention data.
        </p>
        <div className="bg-teal-50/60 rounded-2xl p-4 border border-teal-200 text-slate-800 text-xs leading-relaxed font-semibold flex gap-2">
          <Lightbulb className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
          What it helps you look for: whether students who use counselor and peer support continue their studies at a different rate from those who do not.
        </div>
      </Card>
    </div>
  );
}
