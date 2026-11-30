export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'STUDENT' | 'ADMIN' | 'UNIVERSITY';
  universityId: string | null;
  universityDomain: string | null;
  universityVerified: boolean;
}

export interface AuthResponse {
  token: string;
  user: User;
}

/**
 * Shape of `GET /api/university/metrics` (backend/src/routes/university.ts).
 * Anonymous aggregates scoped to the caller's `universityId`. The endpoint never
 * returns a student id, name, email, individual answer, check-in or chat log.
 *
 * Small-cohort protection (k = `minCohortSize`, currently 10): nothing is returned
 * that describes fewer than k students.
 * - When fewer than k students have participated, `suppressed` is true,
 *   `classificationDistribution`, `quizMetrics` and `submissionTrend` are empty,
 *   `totalSubmissions`, `participatingStudents` and `participationRate` are null, and
 *   `clusterAverage` is 0. That 0 is a placeholder, not a measurement: never show it.
 * - `null` means "fewer than k, hidden", not zero. `totalStudents` is null when the
 *   campus has fewer than k students; only a literal 0 means "no students".
 *   `participatingStudents` and `participationRate` are also null when the students
 *   who have not participated number 1 to k-1 (the difference would expose them).
 * - Score bands with fewer than k students are merged into one band labelled
 *   "Other (grouped to protect privacy)".
 * - A quiz taken by fewer than k distinct students is left out of `quizMetrics`, so
 *   the list can be shorter than the set of quizzes taken.
 * - A university with no students gets `suppressed: true` and zeros everywhere.
 */
export interface UniversityQuizMetric {
  quizId: string;
  title: string;
  category: string;
  maxScore: number;
  totalSubmissions: number;
  averageScore: number;
  /** Always null: the lowest/highest score in a group is one student's score. */
  minScore: number | null;
  maxObservedScore: number | null;
}

export interface UniversityMetrics {
  university: { id: string; name: string; domain: string | null };
  /**
   * True when breakdowns are withheld because fewer than `minCohortSize` students
   * participated. Optional only so an older API build (which omits it) reads as false.
   */
  suppressed?: boolean;
  /** Participation threshold below which breakdowns are suppressed (currently 10). */
  minCohortSize?: number;
  /** null when fewer than `minCohortSize` students are enrolled (hidden, not zero). */
  totalStudents: number | null;
  /** null when hidden (see above). */
  participatingStudents?: number | null;
  /** null when hidden (see above). */
  participationRate?: number | null;
  /** null when `suppressed`. */
  totalSubmissions: number | null;
  /** 0 when `suppressed`; do not display in that case. */
  clusterAverage: number;
  /** Plain band labels such as "Steady" (never raw stored JSON). Empty when suppressed. */
  classificationDistribution: { label: string; count: number; percentage: number }[];
  /** Empty when suppressed; omits quizzes with fewer than `minCohortSize` students. */
  quizMetrics: UniversityQuizMetric[];
  /**
   * Submissions per bucket, oldest first. Buckets are weeks (`date` is the Monday, UTC)
   * and are merged forward until each covers at least `minCohortSize` students, so a
   * bucket can span more than one week. Empty when suppressed.
   */
  submissionTrend: { date: string; count: number }[];
}

/**
 * Shape of `GET /api/admin/metrics` (backend/src/routes/admin.ts) — system-wide,
 * ADMIN-only, and not scoped to any university. `avgDailyMood` is null when no
 * DailyCheckin rows exist, so callers must handle null rather than assume a number.
 */
export interface AdminMetrics {
  totalSubmissions: number;
  totalUniqueUsers: number;
  classificationMetrics: {
    classification: string;
    count: number;
    averageScore: number;
    maxScore: number;
    minScore: number;
  }[];
  quizMetrics: {
    quizId: string;
    title: string;
    category: string;
    maxScore: number;
    totalSubmissions: number;
    averageScore: number;
  }[];
  submissionTrend: { date: string; count: number }[];
  avgDailyMood: number | null;
  totalCheckins: number;
}

/** One row of `GET /api/admin/students`, which returns `{ students: AdminStudent[] }`. */
export interface AdminStudent {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  createdAt: string;
  university: { name: string; domain: string | null } | null;
}
