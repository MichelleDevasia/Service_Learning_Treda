import { localDateField } from './classSession';
import type { AcademicEvent } from './student';

export type CalendarKind = 'semester_start' | 'semester_end' | 'exam' | 'holiday' | 'announcement' | 'assignment';
export interface CalendarEntry {
  id: string;
  kind: CalendarKind;
  semesterId?: string;
  semesterNumber?: number;
  title: string;
  details: string;
  location?: string;
  subjectCode?: string;
  subjectId?: string;
  quizId?: string | null;
  quizOpensAt?: string | null;
  quizClosesAt?: string | null;
  quizClosed?: boolean;
  eventDate?: string | null;
  publishOn?: string | null;
  published?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
}

export const calendarLabels: Record<CalendarKind, string> = {
  semester_start: 'Semester starts', semester_end: 'Semester ends', exam: 'Examination',
  holiday: 'Holiday', announcement: 'Announcement', assignment: 'Assignment deadline',
};

export function toAcademicEvent(entry: CalendarEntry): AcademicEvent {
  const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  const start = entry.startsAt ? new Date(entry.startsAt) : null;
  const time = start ? clock.format(start) + (entry.endsAt ? ' - ' + clock.format(new Date(entry.endsAt)) : '') : 'All day';
  return {
    id: entry.id,
    title: entry.title,
    date: entry.eventDate || (start ? localDateField(start).slice(0, 10) : ''),
    time,
    subjectCode: entry.subjectCode,
    description: entry.details,
    location: entry.location,
    category: entry.kind === 'semester_start' || entry.kind === 'semester_end' ? 'term' : entry.kind,
  };
}
