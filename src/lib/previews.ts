import type { ComponentType } from 'react';
import { Activity, Compass, ShieldAlert, TrendingUp } from 'lucide-react';

/* The four sample (Previews) pages: order, titles and demo copy. Invented, not campus data. */

export type PreviewId = 'engagement' | 'landscape' | 'warning' | 'outcomes';

export const SAMPLE_BANNER = 'Sample data — not your students';

interface PreviewItem {
  id: PreviewId;
  label: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' }>;
  question: string;
  blurb: string;
  shows: string;
  action: string;
  /** What WellMindly would need before this view can show live figures. */
  needs: string;
}

/** Demo order: is it used, what is on students' minds, where to act, what it is worth. */
export const PREVIEW_ITEMS: readonly PreviewItem[] = [
  {
    id: 'engagement',
    label: 'Engagement & Coverage',
    icon: TrendingUp,
    question: 'Are students using it?',
    blurb: 'How widely and how often students use the service across a term.',
    shows: 'How many students take part, when they come back, and how activity moves through the term.',
    action: 'Time reminders for the weeks when activity drops, and check that welcome-week sign-ups turn into repeat use.',
    needs: 'Coverage windows and repeat use need a term calendar and per-student session history.',
  },
  {
    id: 'landscape',
    label: 'Emotional Landscape',
    icon: Activity,
    question: 'What is on students’ minds?',
    blurb: 'Themes and pressure periods across a term.',
    shows: 'The themes students raise most often and the weeks when pressure peaks, across the whole cohort.',
    action: 'Plan workshops, counselor drop-ins and messages around the themes and weeks that matter most.',
    needs: 'Themes need students to pick, anonymously, what is on their mind when they check in, plus a term calendar. Staff never see or analyse what students write.',
  },
  {
    id: 'warning',
    label: 'Early Warning',
    icon: ShieldAlert,
    question: 'Where should we act first?',
    blurb: 'Groups of students where a signal is moving.',
    shows: 'Groups of 10 or more students where stress or belonging signals have moved, with a suggested response.',
    action: 'Let the relevant school, department or year lead know, and offer that group counselor time early.',
    needs: 'Group-level alerts need year of study and school or department on the student record, plus a weekly baseline.',
  },
  {
    id: 'outcomes',
    label: 'Outcomes & ROI',
    icon: Compass,
    question: 'What difference does it make?',
    blurb: 'Retention and fee impact for a leadership pack.',
    shows: 'Whether students who use WellMindly continue their studies at a higher rate, and what that is worth.',
    action: 'Take the comparison to leadership when reviewing the support budget.',
    needs: 'Retention needs registration and withdrawal records from your student registry, which WellMindly is not connected to.',
  },
];

