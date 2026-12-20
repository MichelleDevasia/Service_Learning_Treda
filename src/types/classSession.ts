import type { AcademicEvent } from './student';

export type AttendanceMark = 'present' | 'absent' | 'excused';

export interface ClassSession {
  id: string;
  mappingId: string;
  academicYearId: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  title: string;
  location: string;
  startsAt: string;
  endsAt: string;
  cancelled: boolean;
  markedCount: number | null;
  attendance: AttendanceMark | null;
}

export function localDateField(value: string | Date) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function toCalendarEvent(session: ClassSession): AcademicEvent {
  const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  return {
    id: session.id, title: session.title, date: localDateField(session.startsAt).slice(0, 10),
    time: time.format(new Date(session.startsAt)) + ' - ' + time.format(new Date(session.endsAt)),
    category: 'class', subjectCode: session.subjectCode,
    description: session.subjectName, location: session.location,
  };
}

export function attendanceCounts(sessions: ClassSession[]) {
  const present = sessions.filter(session => session.attendance === 'present').length;
  const absent = sessions.filter(session => session.attendance === 'absent').length;
  const excused = sessions.filter(session => session.attendance === 'excused').length;
  const percentage = present + absent ? Math.round(present * 1000 / (present + absent)) / 10 : null;
  return { present, absent, excused, percentage };
}
