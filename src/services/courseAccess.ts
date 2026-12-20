import { useEffect, useState } from 'react';
import type { Course } from '../types/course';

type Access = Pick<Course, 'accessDeadline' | 'accessEndsAt' | 'accessDays' | 'accessExpired'>;

export function formatCourseDeadline(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date(value));
}

export function courseAccessLabel(course: Access, expired: boolean) {
  const deadline = course.accessDeadline || course.accessEndsAt;
  if (deadline) return (expired ? 'Access ended ' : 'Access until ') + formatCourseDeadline(deadline) + ' (local time)';
  if (course.accessDays) return course.accessDays + ' days of access from first enrolment';
  return 'No fixed access deadline';
}

export function useCourseAccessExpired(course: Access) {
  const time = Date.parse(course.accessDeadline || course.accessEndsAt || '');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!Number.isFinite(time) || now >= time) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, Math.min(time - Date.now(), 2_000_000_000)));
    return () => window.clearTimeout(timer);
  }, [now, time]);
  return Boolean(course.accessExpired || now >= time);
}
