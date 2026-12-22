import type { MoodWeek } from '../types';
import { formatDay } from './metrics';

/**
 * Labels for the Mood trends section and the PDF. They only re-label what the API sends:
 * nothing here works out a figure the API withheld.
 */

export const MOOD_SCALE_NOTE = '1 = Awful, 2 = Down, 3 = Okay, 4 = Good, 5 = Great';

export const OPTIONAL_DETAILS_NOTE = 'Year of study is optional; figures by year cover students who chose to share it';

const YEAR_LABELS: Record<string, string> = {
  FIRST: 'First year',
  SECOND: 'Second year',
  THIRD: 'Third year',
  FOURTH_PLUS: 'Fourth year or later',
  POSTGRADUATE: 'Postgraduate',
};

/** A group's label. The "not given" group covers "prefer not to say" and no answer. */
export function groupLabel(key: string, notGivenKey: string): string {
  if (key === notGivenKey) return 'Not given';
  return YEAR_LABELS[key] ?? key;
}

/** "Week of 28 Sep 2026". */
export const weekLabel = (w: MoodWeek, withYear = true): string => `Week of ${formatDay(w.weekStart, withYear)}`;

/** "3.5 out of 5". */
export const ratingText = (r: number): string => `${r.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} out of 5`;

/** True when at least one campus week is shown. */
export const anyMoodShown = (weeks: MoodWeek[] | undefined): boolean => !!weeks && weeks.some((w) => !w.hidden);
