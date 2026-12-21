import { useStudentText } from '../../../i18n/useStudentText';
import { useStudentPortal } from '../../../context/StudentPortalContext';
import { attendanceCounts } from '../../../types/classSession';

const cell = 'px-3 py-2';

export function LiveAttendanceView() {
  const ui = useStudentText();
  const { classSessions, classSessionsLoading, classSessionsError, reloadClassSessions } = useStudentPortal();
  const totals = attendanceCounts(classSessions);
  const recorded = classSessions.filter(session => session.attendance);
  const subjects = [...new Map(recorded.map(session => [session.subjectId, session.subjectName])).entries()];
  return (
    <section aria-label={ui("Academic attendance")} className="space-y-5 text-left">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div>
          <h1 className="text-lg font-bold text-white">{ui("Academic Attendance")}</h1>
          <p className="text-sm text-slate-400">{ui("Attendance for your current semester. Unmarked and excused sessions are excluded from the percentage.")}</p>
        </div>
        <button type="button" onClick={reloadClassSessions} disabled={classSessionsLoading}
          className="rounded-lg border border-slate-600 px-3 py-2 text-sm disabled:opacity-50">{ui("Refresh attendance")}</button>
      </div>
      {classSessionsLoading && <p role="status" className="text-slate-300">{ui("Loading attendance...")}</p>}
      {classSessionsError && <p role="alert" className="text-rose-300">{ui(classSessionsError)}</p>}
      {!classSessionsLoading && !classSessionsError && (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['Overall attendance', totals.percentage === null ? 'No marks yet' : totals.percentage + '%'],
              ['Present', totals.present], ['Absent', totals.absent], ['Excused', totals.excused],
            ].map(([label, value]) => (
              <div key={ui(String(label))} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                <dt className="text-sm text-slate-400">{ui(String(label))}</dt>
                <dd className="mt-1 font-bold text-white">{typeof value === 'string' ? ui(value) : value}</dd>
              </div>
            ))}
          </dl>
          {!recorded.length ? <p className="text-slate-400">{ui("No attendance has been recorded for your enrolment.")}</p> : (
            <>
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 p-3">
                <table className="w-full text-left text-sm">
                  <caption className="pb-2 text-left font-semibold">{ui("Attendance by subject")}</caption>
                  <thead><tr>{['Subject', 'Present', 'Absent', 'Excused', 'Attendance'].map(label => <th key={ui(String(label))} scope="col" className={cell}>{ui(String(label))}</th>)}</tr></thead>
                  <tbody>{subjects.map(([id, name]) => {
                    const counts = attendanceCounts(recorded.filter(session => session.subjectId === id));
                    return <tr key={id} className="border-t border-slate-800">
                      <th scope="row" className={cell}>{name}</th>
                      <td className={cell}>{counts.present}</td><td className={cell}>{counts.absent}</td><td className={cell}>{counts.excused}</td>
                      <td className={cell}>{counts.percentage === null ? ui('No counted marks') : counts.percentage + '%'}</td>
                    </tr>;
                  })}</tbody>
                </table>
              </div>
              <div className="space-y-2">
                <h2 className="font-semibold text-white">{ui("Session records")}</h2>
                {[...recorded].reverse().map(session => <article key={session.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900 p-3">
                  <div>
                    <h3 className="text-sm font-semibold">{session.title}</h3>
                    <p className="text-xs text-slate-400">{session.subjectName} / {new Date(session.startsAt).toLocaleString()}</p>
                  </div>
                  <span className="capitalize text-sm">{ui(session.attendance || '')}</span>
                </article>)}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
