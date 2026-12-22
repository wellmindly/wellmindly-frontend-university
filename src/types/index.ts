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
  /**
   * Newer API only (wellmindly-backend #62): figures are recomputed once a day from data up
   * to `asOf` (ISO, the start of the current UTC day) and every count, average and percentage
   * is rounded to the nearest 5. Absent on older builds.
   */
  asOf?: string;
  updateFrequency?: 'daily' | string;
  /** Newer API only (wellmindly-backend #111): weekly campus mood from daily check-ins. */
  moodTrend?: MoodTrend;
  /** Only when requested with `?groupBy=yearOfStudy` or `?groupBy=faculty`. */
  groups?: GroupView;
}

export type MoodBandId = 'low' | 'okay' | 'good';

/**
 * One complete week (Monday to Sunday, UTC). `hidden` weeks, and every null figure, are
 * "fewer than 10 students": never show them as zero.
 */
export interface MoodWeek {
  weekStart: string;
  hidden: boolean;
  students: number | null;
  /** Average of each student's weekly average, 1 (Awful) to 5 (Great), rounded to 0.5. */
  averageRating: number | null;
  /** Campus weeks only. Group weeks always send null (bands are never split by group). */
  bands: { id: MoodBandId; share: number | null }[] | null;
}

export interface MoodTrend {
  scale: { min: number; max: number };
  bands: { id: MoodBandId; label: string }[];
  /** The 12 complete weeks before the current one, oldest first. */
  weeks: MoodWeek[];
}

export type GroupDimension = 'yearOfStudy' | 'faculty';

export interface GroupItem {
  /** A year or faculty value, or `notGivenKey` for students who did not say. */
  key: string;
  /** True when the whole group is withheld: every figure below is then null. */
  hidden: boolean;
  students: number | null;
  quizMetrics: { quizId: string; title: string; totalSubmissions: number | null; averageScore: number | null }[];
  moodTrend: MoodWeek[];
}

export interface GroupView {
  dimension: GroupDimension;
  notGivenKey: string;
  items: GroupItem[];
}
