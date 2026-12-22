import { ErrorBoundary } from '../components/ErrorBoundary';
import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import {
  Building2,
  ShieldAlert,
  LogOut,
  Download,
  Shield,
  Eye,
  AlertTriangle,
  RefreshCw
} from "lucide-react";
import { openConsentPreferences } from "../lib/analytics";
import { anyMoodShown, MOOD_SCALE_NOTE, ratingText, weekLabel } from "../lib/mood";
import { motion, AnimatePresence } from "framer-motion";
import api, { apiErrorMessage } from "../services/api";
import type { UniversityMetrics } from "../types";
import { usePageTitle } from '../lib/usePageTitle';
import { activityPeriods, formatCount, freshnessNote, glanceSentences, METRIC_EXPLANATIONS, quizReading } from "../lib/metrics";
import { CampusOverview } from "../components/CampusOverview";
import { Previews } from "../components/Previews";
import { PREVIEW_ITEMS, type PreviewId } from "../lib/previews";

/**
 * Tabs whose figures have no source in the database yet. They are laid out but
 * badged as illustrative, because presenting invented percentages as this
 * campus's data would be a misrepresentation — see tasks/BUGS.md B-156.
 * `overview` is the only tab wired to real aggregates.
 */
const ILLUSTRATIVE_TABS = ["previews"] as const;


/** A dash, not a zero: an empty fetch must not read as a real measurement of nothing. */
const EM_DASH = "—";

/** A value the API withheld (null) because it describes fewer than the minimum cohort. */
const HIDDEN = "Hidden";

export function UniversityDashboard() {
  usePageTitle('Dashboard');
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'previews' | 'reports'>('overview');
  const [previewTab, setPreviewTab] = useState<PreviewId | null>(null);
  // Opening a preview unmounts the card that had focus: focus the back button on mount, and on
  // going back focus the card that was opened. Callback refs run on mount, so this also holds
  // when the transition animation delays the new content.
  const [returnFocusTo, setReturnFocusTo] = useState<PreviewId | null>(null);
  const focusOnMount = useCallback((el: HTMLElement | null) => el?.focus(), []);

  const [metrics, setMetrics] = useState<UniversityMetrics | null>(null);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [metricsLoadedAt, setMetricsLoadedAt] = useState<Date | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reloadMetrics = useCallback(() => {
    setMetricsLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get<UniversityMetrics>("/university/metrics");
        if (!cancelled) {
          setMetrics(data);
          setMetricsError(null);
          setMetricsLoadedAt(new Date());
        }
      } catch (err) {
        if (!cancelled) {
          setMetricsError(
            apiErrorMessage(err, "Campus figures are unavailable right now. Please try again in a few minutes.")
          );
        }
      } finally {
        if (!cancelled) setMetricsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // Sidebar Menu Config
  const menuItems = [
    { id: 'overview' as const, label: 'Campus Overview', icon: Building2 },
    { id: 'previews' as const, label: 'Previews', icon: Eye },
    { id: 'reports' as const, label: 'Reports', icon: Download },
  ];

  // Only the name /university/metrics returns. A name guessed from the email domain
  // ("Ci-campus University") was shown while loading and could be wrong.
  const campusName = metrics?.university?.name || "Your campus";
  const campusNameLoading = metricsLoading && !metrics?.university?.name;

  // null is the API's "fewer than the minimum cohort, withheld"; undefined is "no data
  // yet" (loading or failed). They are shown differently so a hidden figure is not
  // mistaken for a missing one.
  const num = (v: number | undefined | null) =>
    v === null ? HIDDEN : typeof v === "number" && Number.isFinite(v) ? v.toLocaleString() : EM_DASH;
  const pct = (v: number | undefined | null) =>
    v === null ? HIDDEN : typeof v === "number" && Number.isFinite(v) ? `${v}%` : EM_DASH;

  const hasMetrics = !!metrics && !metricsError;
  // Small-cohort protection (see UniversityMetrics in types): below the threshold the
  // API withholds every breakdown and sends clusterAverage as a placeholder 0. An
  // older API build omits the flag, which reads as "not suppressed".
  const minCohort = metrics?.minCohortSize ?? 10;
  const suppressed = hasMetrics && metrics.suppressed === true;
  const noStudents = hasMetrics && metrics.totalStudents === 0;
  const suppressedMessage = noStudents
    ? "No students are affiliated with your campus yet."
    : `Hidden: fewer than ${minCohort} students have completed an assessment.`;
  // Coverage of a zero-student campus is undefined, not 0%.
  const coverageRate = noStudents ? undefined : metrics?.participationRate;
  const quizzes = [...(metrics?.quizMetrics ?? [])].sort((a, b) => b.totalSubmissions - a.totalSubmissions);

  // Keep the active tab visible in the horizontally scrolling phone tab strip.
  const tabStripRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const active = tabStripRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    active?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [activeTab]);

  // PDF Download Handler
  const handleDownloadReport = async (mode: "live" | "sample") => {
    // Loaded on demand: jsPDF is large and only needed when a report is requested.
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4"
    });

    // Colors

    // Header
    doc.setFillColor(77, 41, 91); // Plum
    doc.rect(0, 0, 210, 45, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(20);
    doc.text(mode === "live" ? "WellMindly Campus Report" : "WellMindly Campus Analytics — Sample Pack", 15, 18);

    doc.setFont("Helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(220, 220, 220);
    doc.text("Anonymized aggregate reports for campus administration", 15, 25);
    doc.text(campusName, 15, 30);
    doc.setFontSize(8);
    doc.text(
      mode === "live"
        ? "Live aggregates only. Every figure in this report describes your campus; it contains no sample content."
        : "SAMPLE PACK — sections 1, 2 and 5 use your live aggregates; sections 3 and 4 are illustrative examples, not your students.",
      15,
      37
    );

    // Metadata
    doc.setFillColor(248, 250, 252);
    doc.rect(15, 55, 180, 25, "F");
    doc.setDrawColor(226, 232, 240);
    doc.rect(15, 55, 180, 25, "S");

    doc.setTextColor(71, 85, 105);
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(9);
    doc.text("REPORT METADATA", 20, 61);

    doc.setFont("Helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text(
      "Generated: " +
        new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }),
      20,
      67
    );
    doc.text("License Type: Campus-Wide Beta", 20, 72);
    if (mode === "live" && hasMetrics) {
      const fresh = freshnessNote(metrics);
      doc.text(
        fresh
          ? fresh.charAt(0).toUpperCase() + fresh.slice(1)
          : "Figures as of " +
              (metricsLoadedAt ?? new Date()).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }),
        20,
        77
      );
    }
    doc.text(
      "Enrolled Students: " + (metrics?.totalStudents === null ? `Hidden (fewer than ${minCohort} students)` : num(metrics?.totalStudents)),
      110,
      67
    );
    doc.text(
      "Cohort Coverage / Active: " +
        (coverageRate === null || metrics?.participatingStudents === null
          ? `Hidden (fewer than ${minCohort} students)`
          : pct(coverageRate) + " (" + num(metrics?.participatingStudents) + " active)"),
      110,
      72
    );

    // Section 1: Executive Summary
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(77, 41, 91);
    doc.text("1. Executive Summary", 15, 95);

    doc.setFont("Helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    const summaryText = "WellMindly provides a safe, anonymous precursor to campus care support systems. This report compiles macroscopic, aggregate trends for the cohort named above. Campus administration receives aggregates only: no individual names, emails, check-ins, chat logs or quiz answers are exposed by the reporting API.";
    const splitSummary = doc.splitTextToSize(summaryText, 180);
    doc.text(splitSummary, 15, 101);

    // Section 2: Macro-Level Cohort Indicators
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(77, 41, 91);
    doc.text("2. Macro-Level Indicators", 15, 125);

    // Draw score card
    doc.setFillColor(241, 245, 249);
    doc.rect(15, 131, 55, 30, "F");
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(18);
    doc.text(num(metrics?.totalSubmissions), 25, 144);
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text("Assessments Completed", 21, 152);
    if (metrics?.totalSubmissions === null) {
      doc.setFontSize(6.5);
      doc.text(`Hidden: fewer than ${minCohort} students`, 21, 157);
    }

    // Draw engagement card
    doc.setFillColor(241, 245, 249);
    doc.rect(77, 131, 55, 30, "F");
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(18);
    doc.text(pct(coverageRate), 94, 144);
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text("Student Cohort Coverage", 83, 152);
    if (coverageRate === null) {
      doc.setFontSize(6.5);
      doc.text(`Hidden: fewer than ${minCohort} students`, 83, 157);
    }

    if (mode === "sample") {
      // Section 3: Severity Segmentation — illustrative. The stored classification
      // labels come from different instruments and cannot be tiered into one
      // mild/moderate/severe scale without a backend mapping (BUGS.md B-157).
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(77, 41, 91);
      doc.text("3. Severity Segmentation (Risk Distribution)", 15, 175);
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(180, 83, 9);
      doc.text("ILLUSTRATIVE — NOT YOUR COHORT'S FIGURES", 150, 175);

      doc.setFont("Helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);

      // Mild Risk: 64%
      doc.text("Mild Tiers (Safe / Self-Discovery Enabled)", 15, 183);
      doc.setFillColor(224, 242, 254);
      doc.rect(15, 186, 180, 4, "F");
      doc.setFillColor(14, 165, 233);
      doc.rect(15, 186, 180 * 0.64, 4, "F");
      doc.text("64%", 185, 183);

      // Moderate Risk: 24%
      doc.text("Moderate Tiers (Counselor Sessions Offered)", 15, 196);
      doc.setFillColor(254, 243, 199);
      doc.rect(15, 199, 180, 4, "F");
      doc.setFillColor(245, 158, 11);
      doc.rect(15, 199, 180 * 0.24, 4, "F");
      doc.text("24%", 185, 196);

      // Severe Risk: 12%
      doc.text("Severe Tiers (Helpline Directory Routing)", 15, 209);
      doc.setFillColor(254, 226, 226);
      doc.rect(15, 212, 180, 4, "F");
      doc.setFillColor(239, 68, 68);
      doc.rect(15, 212, 180 * 0.12, 4, "F");
      doc.text("12%", 185, 209);

      // Section 4: Key Insights & Recommendations — illustrative narrative. The
      // retention and faculty claims have no measurement behind them; they are
      // examples of the analysis this pack will carry, clearly marked as such.
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(77, 41, 91);
      doc.text("4. Academic Insights & Intervention Strategy", 15, 230);
      doc.setFontSize(7.5);
      doc.setTextColor(180, 83, 9);
      doc.text("ILLUSTRATIVE EXAMPLES", 150, 230);

      doc.setFont("Helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text("• Example: stress spikes concentrated around the pre-exam period. Action: launch targeted peer support campaigns the week before.", 15, 237);
      doc.text("• Example: a faculty reporting elevated burnout flags. Action: coordinate with department deans to embed relaxation resources.", 15, 243);
      doc.text("• Example: comparing term retention between engaged and non-engaged cohorts. Requires registry data WellMindly does not hold today.", 15, 249);
    }

    // Real per-assessment figures, if the fetch succeeded.
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(77, 41, 91);
    const y5 = mode === "sample" ? 261 : 175;
    doc.text(`${mode === "sample" ? "5" : "3"}. Assessment Participation (live aggregates)`, 15, y5);
    doc.setFont("Helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    if (suppressed || !hasMetrics) {
      doc.text(
        "• " + (hasMetrics ? suppressedMessage : "Live figures were unavailable when this report was generated."),
        15,
        y5 + 6
      );
    } else if (quizzes.length > 0) {
      quizzes.slice(0, mode === "sample" ? 3 : 8).forEach((q, i) => {
        // Same reading as the on-screen rows: a mean only when it fits its maximum.
        const r = quizReading(q);
        doc.text(
          `• ${q.title} — ${r.submissions}` + (r.mean ? `, ${r.mean.toLowerCase()}` : ""),
          15,
          y5 + 6 + i * 5
        );
      });
    } else if ((metrics?.totalSubmissions ?? 0) > 0) {
      doc.text(
        `• No single assessment has been taken by ${minCohort} or more students yet, so per-assessment figures are withheld.`,
        15,
        y5 + 6
      );
    } else {
      doc.text("• No assessments have been completed by this cohort yet.", 15, y5 + 6);
    }

    // Live report only: the at-a-glance sentences, activity over time and what each figure
    // means, flowing onto a second page when needed. Same helpers as Campus Overview, so the
    // PDF and the screen always agree. Nothing is added when figures are withheld.
    // Mood trends are counted separately from assessments, so they can appear even when the
    // assessment figures are withheld.
    const moodTrend = metrics?.moodTrend;
    const moodShown = anyMoodShown(moodTrend?.weeks);
    if (mode === "live" && hasMetrics && (!suppressed || moodShown)) {
      let section = 4;
      let y = y5 + 6 + Math.max(1, Math.min(quizzes.length, 8)) * 5 + 6;
      const ensure = (h: number) => {
        if (y + h > 278) {
          doc.addPage();
          y = 20;
        }
      };
      const heading = (text: string) => {
        ensure(22); // never leave a heading alone at the foot of a page
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(9);
        doc.setTextColor(77, 41, 91);
        doc.text(text, 15, y);
        y += 6;
        doc.setFont("Helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);
      };
      const bullet = (text: string) => {
        const lines = doc.splitTextToSize("• " + text, 180) as string[];
        ensure(lines.length * 4.2);
        doc.text(lines, 15, y);
        y += lines.length * 4.2 + 0.8;
      };

      const periods = suppressed ? [] : activityPeriods(metrics.submissionTrend ?? []);
      if (!suppressed) {
        heading(`${section++}. At a glance`);
        glanceSentences(metrics).forEach(bullet);
      }
      if (periods.length > 0) {
        y += 2;
        heading(`${section++}. Assessments completed over time (latest periods)`);
        const latest = periods.slice(-10).reverse();
        const peak = latest.reduce((m, p) => Math.max(m, p.count), 0);
        latest.forEach((p) => {
          ensure(5);
          doc.text(p.label, 15, y);
          doc.text(formatCount(p.count), 110, y, { align: "right" });
          doc.setFillColor(13, 148, 136);
          if (peak > 0) doc.rect(114, y - 2.6, Math.max(0.5, (p.count / peak) * 80), 3, "F");
          y += 5;
        });
        bullet(`Quiet weeks are merged with the following weeks until each period covers at least ${minCohort} students.`);
      }

      if (moodTrend && moodShown) {
        y += 2;
        heading(`${section++}. Mood trends (whole campus, by week)`);
        bullet(`Average of students' daily mood check-ins (${MOOD_SCALE_NOTE}). Each student counts once a week. Newest week first.`);
        [...moodTrend.weeks].reverse().forEach((w) => {
          ensure(5);
          doc.text(weekLabel(w), 15, y);
          if (w.hidden || w.averageRating === null) {
            doc.text(`Hidden: fewer than ${minCohort} students`, 70, y);
          } else {
            doc.text(ratingText(w.averageRating), 70, y);
            // Short labels so the line fits the page; the key is in the bullet below.
            const short: Record<string, string> = { low: "Low", okay: "Okay", good: "Good" };
            const parts = moodTrend.bands.map((b) => {
              const share = w.bands?.find((x) => x.id === b.id)?.share ?? null;
              return `${short[b.id] ?? b.label} ${share === null ? "hidden" : `${share}%`}`;
            });
            doc.text(parts.join(" · "), 98, y);
          }
          y += 5;
        });
        bullet(`Low = ${moodTrend.bands.find((b) => b.id === "low")?.label ?? "mostly low"}; Okay = mostly okay; Good = ${moodTrend.bands.find((b) => b.id === "good")?.label ?? "mostly good"}. Shares are of that week's students.`);
        bullet(`A week, or a mood band within a week, with fewer than ${minCohort} students is hidden. Mood bands are never split by year or faculty.`);
      }

      y += 2;
      heading(`${section}. What these figures mean`);
      bullet(`Enrolled students: ${METRIC_EXPLANATIONS.enrolled}`);
      bullet(`Cohort coverage: ${METRIC_EXPLANATIONS.coverage}`);
      bullet(`Assessments completed: ${METRIC_EXPLANATIONS.completed}`);
      if (moodShown) bullet("Mood trends: the weekly average of students' daily check-ins on a 1 to 5 scale, complete weeks only.");
      bullet(`Every figure describes at least ${minCohort} students. A figure that would describe fewer, or could be worked out by subtraction, is withheld.`);
    }

    // Footer on every page
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        ("CONFIDENTIAL · PREPARED FOR " + campusName + " · POWERED BY WELLMINDLY").toUpperCase(),
        15,
        288
      );
      doc.text(`Page ${p} of ${pages}`, 185, 288);
    }

    const slug = campusName.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "") || "Campus";
    doc.save(`WellMindly_${slug}_${mode === "live" ? "Report" : "Sample_Pack"}.pdf`);
  };

  // A failed PDF (e.g. jsPDF could not be fetched offline) used to fail silently.
  const [reportBusy, setReportBusy] = useState<"live" | "sample" | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const downloadReport = async (mode: "live" | "sample") => {
    setReportError(null);
    setReportBusy(mode);
    try {
      await handleDownloadReport(mode);
    } catch {
      setReportError("The PDF could not be created. Check your connection and try again.");
    } finally {
      setReportBusy(null);
    }
  };
  // Both PDFs are built from the live figures: without them a report would be all dashes.
  const reportsUnavailable = !metricsLoading && !hasMetrics;
  const downloadsDisabled = metricsLoading || reportsUnavailable || reportBusy !== null;

  const selectTab = (id: typeof activeTab) => {
    setActiveTab(id);
    setPreviewTab(null);
    setReturnFocusTo(null);
  };

  const renderReportsTab = () => (
    <motion.div
      key="reports-tab"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      className="max-w-2xl bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 sm:p-8 space-y-6"
    >
      <div className="flex items-center gap-4 border-b border-slate-100 pb-5">
        <div className="h-12 w-12 bg-teal-50 text-teal-600 rounded-2xl flex items-center justify-center">
          <Download className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-sm font-black text-slate-900">Reports</h2>
          <p className="text-[11px] text-slate-500 font-semibold mt-1">A4 PDFs for board papers. Choose the live report to share your figures.</p>
        </div>
      </div>

      {reportsUnavailable && (
        <div role="alert" className="bg-rose-50 border border-rose-200 rounded-2xl px-4 py-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-3">
            <p className="text-xs font-semibold text-rose-900 leading-relaxed">
              Your campus figures could not be loaded, so a report would have no figures in it. Try again, then download.
            </p>
            <button
              type="button"
              onClick={reloadMetrics}
              className="min-h-11 inline-flex items-center gap-2 px-4 rounded-xl bg-white border border-rose-300 text-rose-900 text-xs font-bold cursor-pointer hover:bg-rose-100"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </button>
          </div>
        </div>
      )}
      {reportError && (
        <p role="alert" className="bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3 text-xs font-semibold text-rose-900">
          {reportError}
        </p>
      )}

      <div className="space-y-4">
        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-slate-800 text-xs">Download your report</h3>
            <p className="text-[11px] text-slate-500 font-semibold mt-1 leading-relaxed">
              {campusName} · live aggregates only: headline figures, at a glance, participation per assessment, activity over time and what each figure means. Nothing in it is illustrative.
            </p>
          </div>
          <button
            onClick={() => downloadReport("live")}
            disabled={downloadsDisabled}
            className="min-h-11 px-5 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold transition-all border-none flex items-center gap-2 cursor-pointer shadow-sm shadow-teal-600/10 shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{metricsLoading ? "Loading figures…" : reportBusy === "live" ? "Preparing…" : "Download your report"}</span>
          </button>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-slate-800 text-xs">Download sample pack</h3>
            <p className="text-[11px] text-slate-500 font-semibold mt-1 leading-relaxed">
              Your live figures plus two illustrative sections (marked inside the PDF) that show
              reports still to come. Not for sharing as results.
            </p>
          </div>
          <button
            onClick={() => downloadReport("sample")}
            disabled={downloadsDisabled}
            className="min-h-11 px-5 py-2.5 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-slate-800 rounded-xl text-xs font-bold transition-all border border-slate-300 flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{reportBusy === "sample" ? "Preparing…" : "Download sample pack"}</span>
          </button>
        </div>
      </div>
    </motion.div>
  );

  return (
    <div className="min-h-screen bg-slate-50/50 print:bg-white flex flex-col font-sans selection:bg-teal-100">
      
      {/* Top Navigation / App Bar */}
      <header className="print:hidden h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 sticky top-0 z-30 shadow-sm">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {/* Not a control: no pointer cursor or hover motion that would suggest a click. */}
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white shadow-md shadow-teal-600/10 shrink-0">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-3 min-w-0">
            {/* Below 640 px the full title was cut to "WellMindly Unive…" beside the header buttons. */}
            <span className="font-extrabold text-slate-900 tracking-tight text-sm sm:text-base truncate">
              <span className="sm:hidden">WellMindly</span>
              <span className="hidden sm:inline">WellMindly University Portal</span>
            </span>
            <span className="hidden lg:inline-flex shrink-0 px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 text-[10px] font-extrabold border border-teal-100 uppercase tracking-wider">
              Campus Administration
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          {/* Notifications and Settings buttons were removed: neither had a handler,
              and this portal has no notification feed or settings page behind them. */}
          <div className="h-8 w-px bg-slate-200 mx-1 hidden sm:block" />
          
          <div className="flex items-center gap-3">
            <div className="text-right hidden md:block">
              <p className="text-xs font-black text-slate-900 leading-none">{user?.firstName || "University"} {user?.lastName || "Admin"}</p>
              <p className="text-[10px] font-bold text-slate-500 mt-1">{user?.email || "university@wellmindly.com"}</p>
            </div>
            
            <div
              title={`${user?.firstName || "University"} ${user?.lastName || "Admin"}`}
              className="h-9 w-9 rounded-xl bg-gradient-to-tr from-teal-600 to-teal-800 border border-teal-500 shadow-md flex items-center justify-center font-extrabold text-white text-xs"
            >
              {(user?.firstName?.[0] || "U")}{(user?.lastName?.[0] || "A")}
            </div>
            
            <motion.button 
              whileHover={{ scale: 1.1, color: "var(--color-teal-700)" }}
              whileTap={{ scale: 0.9 }}
              onClick={openConsentPreferences} 
              className="flex h-11 w-11 items-center justify-center text-slate-500 hover:text-teal-700 transition-colors rounded-xl bg-slate-50 cursor-pointer border-none"
              title="Cookie & Privacy Preferences"
              aria-label="Cookie and privacy preferences"
            >
              <Shield className="h-5 w-5" />
            </motion.button>
            
            <motion.button 
              whileHover={{ scale: 1.1, color: "var(--color-red-600)" }}
              whileTap={{ scale: 0.9 }}
              onClick={logout} 
              className="flex h-11 w-11 items-center justify-center text-slate-500 hover:text-slate-700 transition-colors rounded-xl bg-slate-50 cursor-pointer border-none"
              title="Log out"
              aria-label="Log out"
            >
              <LogOut className="h-5 w-5" />
            </motion.button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 flex overflow-clip">
        
        {/* Sidebar */}
        <aside className="print:hidden w-64 bg-white border-r border-slate-200 p-4 flex flex-col justify-between shrink-0 hidden md:flex">
          <div className="space-y-6">
            <div className="px-2">
              {campusNameLoading ? (
                <span data-testid="campus-name-loading" aria-hidden="true" className="block h-[23px] rounded-full bg-slate-100 animate-pulse" />
              ) : (
                <span data-testid="campus-name" className="text-[10px] font-black text-teal-700 uppercase tracking-widest bg-teal-50 border border-teal-100 px-3 py-1 rounded-full block text-center truncate">
                  {campusName}
                </span>
              )}
            </div>
            <nav className="space-y-1">
              {menuItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const illustrative = (ILLUSTRATIVE_TABS as readonly string[]).includes(item.id);
                return (
                  <button
                    key={item.id}
                    onClick={() => selectTab(item.id)}
                    aria-current={active ? "page" : undefined}
                    className={`w-full min-h-11 flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer border-none text-left ${
                      active
                        ? "bg-teal-50 text-teal-700 shadow-sm border border-teal-100/50"
                        : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5 shrink-0" />
                    <span className="flex-1">{item.label}</span>
                    {illustrative && (
                      <span
                        className="text-[10px] font-black uppercase tracking-wider text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md shrink-0"
                        title="Layout preview — this tab is not wired to live data yet"
                      >
                        Sample
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="border-t border-slate-100 pt-4 flex items-center gap-3 px-2">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-teal-600 to-teal-800 border border-teal-500 shadow-md flex items-center justify-center font-extrabold text-white text-xs">
              {(user?.firstName?.[0] || "U")}{(user?.lastName?.[0] || "A")}
            </div>
            <div className="text-left min-w-0">
              <p className="text-xs font-black text-slate-900 leading-none truncate">{user?.firstName || "University"} {user?.lastName || "Admin"}</p>
              <p className="text-[10px] font-bold text-slate-500 mt-1 truncate">{user?.email || "university@wellmindly.com"}</p>
            </div>
          </div>
        </aside>

        {/* Content Viewport */}
        <main className="flex-1 min-w-0 overflow-x-clip p-6 sm:p-8">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="max-w-[1400px] mx-auto space-y-6"
          >
            
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  {activeTab === "previews" && previewTab
                    ? `Preview: ${PREVIEW_ITEMS.find((i) => i.id === previewTab)?.label}`
                    : menuItems.find((i) => i.id === activeTab)?.label}
                </h1>
                <p className="text-xs text-slate-500 font-semibold mt-1 flex items-center gap-1.5">
                  <ShieldAlert className="h-4.5 w-4.5 text-teal-600 shrink-0" />
                  Aggregates only. This portal never receives student names, emails, check-ins,
                  chat logs or individual answers.
                </p>
              </div>

            </div>

            {/* Mobile Tab Swiper Indicator */}
            <div
              ref={tabStripRef}
              className="print:hidden flex overflow-x-auto gap-2 py-1 md:hidden no-scrollbar border-b border-slate-100 pb-3 pr-8 [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)]"
            >
              {menuItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => selectTab(item.id)}
                    aria-current={active ? "page" : undefined}
                    className={`min-h-11 px-3.5 py-2 rounded-xl text-[11px] font-black shrink-0 cursor-pointer border-none ${
                      active ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Tab Contents viewport */}
            <div className="min-h-[400px]">
              <ErrorBoundary level={2} resetKey={`${activeTab}-${previewTab ?? ''}`}>
              <AnimatePresence mode="wait">
                {activeTab === 'overview' && (
                  <motion.div
                    key="overview-tab"
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -15 }}
                  >
                    <CampusOverview
                      metrics={metrics}
                      loading={metricsLoading}
                      error={metricsError}
                      loadedAt={metricsLoadedAt}
                      onRetry={reloadMetrics}
                      campusName={campusName}
                    />
                  </motion.div>
                )}
                {activeTab === 'previews' && (
                  <motion.div
                    key={`previews-${previewTab ?? "index"}`}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -15 }}
                  >
                    <Previews
                      open={previewTab}
                      onOpen={(id) => { setReturnFocusTo(null); setPreviewTab(id); }}
                      onBack={() => { setReturnFocusTo(previewTab); setPreviewTab(null); }}
                      returnFocusTo={returnFocusTo}
                      focusOnMount={focusOnMount}
                    />
                  </motion.div>
                )}
                {activeTab === 'reports' && renderReportsTab()}
              </AnimatePresence>
              </ErrorBoundary>
            </div>

          </motion.div>
        </main>
      </div>
    </div>
  );
}
