import type { GroupDimension, MoodWeek } from '../types';
import { formatDay } from './metrics';

/**
 * Labels for the Mood trends section and the PDF. They only re-label what the API sends:
 * nothing here works out a figure the API withheld.
 */

export const MOOD_SCALE_NOTE = '1 = Awful, 2 = Down, 3 = Okay, 4 = Good, 5 = Great';

export const OPTIONAL_DETAILS_NOTE = 'Year and faculty are optional; figures cover students who chose to share them';

const YEAR_LABELS: Record<string, string> = {
  FIRST: 'First year',
  SECOND: 'Second year',
  THIRD: 'Third year',
  FOURTH_PLUS: 'Fourth year or later',
  POSTGRADUATE: 'Postgraduate',
};

const FACULTY_LABELS: Record<string, string> = {
  ARTS_HUMANITIES: 'Arts and humanities',
  BUSINESS: 'Business',
  ENGINEERING_TECH: 'Engineering and technology',
  HEALTH_MEDICINE: 'Health and medicine',
  LAW: 'Law',
  SCIENCES: 'Sciences',
  SOCIAL_SCIENCES: 'Social sciences',
  OTHER: 'Other',
};

/** A group's label. The "not given" group covers "prefer not to say" and no answer. */
export function groupLabel(dimension: GroupDimension, key: string, notGivenKey: string): string {
  if (key === notGivenKey) return 'Not given';
  return (dimension === 'yearOfStudy' ? YEAR_LABELS : FACULTY_LABELS)[key] ?? key;
}

/** "Week of 28 Sep 2026". */
export const weekLabel = (w: MoodWeek, withYear = true): string => `Week of ${formatDay(w.weekStart, withYear)}`;

/** "3.5 out of 5". */
export const ratingText = (r: number): string => `${r.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} out of 5`;

/** True when at least one campus week is shown. */
export const anyMoodShown = (weeks: MoodWeek[] | undefined): boolean => !!weeks && weeks.some((w) => !w.hidden);
