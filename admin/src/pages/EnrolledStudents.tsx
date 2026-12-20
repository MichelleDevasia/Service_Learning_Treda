import { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, GraduationCap, Search, Users } from 'lucide-react';
import { adminAuthService as api } from '../services/adminAuthService';

type Item = { id: string; title: string; count: number };
type Course = Item & { code: string | null; children: Item[] };
type Directory = { academic: Course[]; community: Course[] };
type Student = {
  id: string; name: string; studentId: string | null; accountId: string;
  email: string; enrolledAt: string; status: string; placement: string;
};
type Selection = { path: string; title: string; context: string };
const root = '/api/v1/admin/enrolled-students';
const date = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric',
});
const card = 'rounded-2xl border border-slate-800 bg-slate-900/70';
const action = 'rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-amber-400 hover:bg-amber-500/10';

function useDirectoryData<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let pending = false;
    async function load() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const result = await api.request<T>(path, { signal, cache: 'no-store' });
        if (!signal.aborted) {
          setData(result);
          setError('');
        }
      } catch (err) {
        if (!signal.aborted) {
          setData(undefined);
          setError(err instanceof Error ? err.message : 'Could not load enrolments.');
        }
      } finally {
        pending = false;
      }
    }
    void load();
    const timer = window.setInterval(load, 15000);
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', load);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
      document.removeEventListener('visibilitychange', load);
    };
  }, [path, revision]);
  const status = error ? <div role="alert" className="space-y-3 text-rose-300">
    <p>{error}</p><button className={action} onClick={() => setRevision(n => n + 1)}>Retry</button>
  </div> : !data ? <p role="status">Loading enrolments...</p> : null;
  return { data, status, reload: () => setRevision(n => n + 1) };
}

function Filter({ value, change, label }: { value: string; change: (v: string) => void; label: string }) {
  return <label className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-slate-400 focus-within:border-amber-400">
    <Search size={16} />
    <input type="search" aria-label={label} placeholder={label} value={value}
      className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none"
      onChange={e => change(e.target.value)} />
  </label>;
}

function Roster({ selection, history }: { selection: Selection; history: boolean }) {
  const { data, status } = useDirectoryData<Student[]>(root + selection.path + '?history=' + history);
  const [search, setSearch] = useState('');
  if (!data) return status;
  const rows = data.filter(s => [s.name, s.studentId, s.accountId, s.email, s.placement, s.status]
    .join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="flex items-center gap-2 font-semibold"><Users size={18} className="text-amber-400" />
        {rows.length} of {data.length} {history ? 'enrolment records' : 'active students'}</p>
      <Filter value={search} change={setSearch} label="Search name, ID, email or cohort" />
    </div>
    {!rows.length ? <p className="py-6 text-center text-slate-400">{search ? 'No matching students.' :
      history ? 'No enrolments recorded.' : 'No active enrolments.'}</p> :
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-4 [&_th]:p-3">
          <thead className="bg-slate-950 text-xs uppercase tracking-wide text-slate-400">
            <tr><th>Student</th><th>Student ID</th><th>Email</th><th>Enrolled (IST)</th><th>Status</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-800">{rows.map(s => <tr key={s.id} className="hover:bg-slate-800/40">
            <td><strong>{s.name}</strong>{s.placement && <p className="mt-1 text-xs text-slate-400">{s.placement}</p>}</td>
            <td>{s.studentId || <span className="block max-w-44 break-all text-xs text-slate-400">Account ID<br />{s.accountId}</span>}</td>
            <td>{s.email}</td><td className="whitespace-nowrap">{date.format(new Date(s.enrolledAt))}</td>
            <td><span className={'rounded-full px-2.5 py-1 text-xs font-semibold capitalize ' +
              (s.status === 'active' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-slate-800 text-slate-300')}>{s.status}</span></td>
          </tr>)}</tbody>
        </table>
      </div>}
  </div>;
}

type Enrolment = {
  id: string; kind: 'academic' | 'community'; target: string;
  title: string; status: string; since: string;
};
type RegisteredStudent = {
  enrolments: Enrolment[];
  id: string; name: string; username: string; email: string; mobile: string | null;
  studentId: string | null; role: 'student' | 'user'; status: string; verified: boolean;
  academic: boolean; community: boolean; registered: string; updated: string; terms: string | null;
  programme: string | null; year: string | null; semester: string | null; details: string | null;
  department: string | null; birth: string | null; address: string | null;
  qualification: string | null; avatar: string | null;
};

function StudentDetails({ student: s }: { student: RegisteredStudent }) {
  const fields = {
    'Account ID': s.id, 'Student ID': s.studentId, 'Full name': s.name, Username: s.username,
    Email: s.email, Mobile: s.mobile, 'Date of birth': s.birth, Address: s.address,
    Department: s.department,
    ...(s.role === 'student' ? {
      Programme: s.programme, 'Academic year': s.year, Semester: s.semester, 'Enrolment details': s.details,
    } : { Qualification: s.qualification, 'Profile image URL': s.avatar }),
    'Account status': s.status, 'Email verification': s.verified ? 'Verified' : 'Pending',
    'Registered (IST)': date.format(new Date(s.registered)),
    'Account updated (IST)': date.format(new Date(s.updated)),
    'Terms accepted (IST)': s.terms && date.format(new Date(s.terms)),
  };
  return <dl className="grid gap-4 rounded-xl bg-slate-950/60 p-5 text-sm sm:grid-cols-2 xl:grid-cols-3">
    {Object.entries(fields).map(([label, value]) => <div key={label}>
      <dt className="mb-1 text-xs text-slate-400">{label}</dt>
      <dd className="whitespace-pre-line [overflow-wrap:anywhere]">{value || 'Not provided'}</dd>
    </div>)}
  </dl>;
}

type Choice = { id: string; title: string; subjects: string[]; programmeId?: string };
type Choices = { academic: Choice[]; community: Choice[]; years: { id: string; label: string }[] };
const field = 'mt-1 block w-full min-w-0 rounded-lg border border-slate-700 bg-slate-900 p-3 text-white';

function EnrolForm({ student, close, saved }: {
  student: RegisteredStudent; close: () => void; saved: (title: string) => void;
}) {
  const path = root + '/all/' + student.id;
  const {data, status} = useDirectoryData<Choices>(path + '/choices');
  const [kind, setKind] = useState<'academic' | 'community'>(student.role === 'student' ? 'academic' : 'community');
  const [target, setTarget] = useState('');
  const [year, setYear] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const academic = kind === 'academic';
  const alreadyEnrolled = (item: Choice) => student.enrolments.some(e =>
    e.kind === kind && e.target === (item.programmeId || item.id) &&
    (e.status === 'active' || (!academic && e.status === 'completed')));
  const selected = data?.[kind].find(item => item.id === target);
  const cohort = data?.years.find(y => y.id === year);
  const ready = selected && !alreadyEnrolled(selected) && (!academic || cohort);
  const title = selected && selected.title + (academic && cohort ? ' / ' + cohort.label : '');

  async function confirm() {
    if (!selected || !ready || busy || !title) return;
    if (!window.confirm('Enroll ' + student.name + ' (@' + student.username + ') in ' + title + '?')) return;
    setBusy(true);
    setError('');
    try {
      const payload = academic
        ? {kind, programmeId: selected.programmeId, semesterId: selected.id, yearId: year}
        : {kind, courseId: selected.id};
      await api.request(path + '/enrol', {method:'POST', body:JSON.stringify(payload)});
      saved(title);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to enrol this learner.');
    } finally {
      setBusy(false);
    }
  }

  return <fieldset disabled={busy} className="my-3 min-w-0 space-y-4 rounded-xl border border-amber-500/30 bg-slate-950 p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">Enroll Student &middot; {student.name} (@{student.username})</h3>
      <button className={action} onClick={close}>Cancel</button>
    </div>
    {status}
    {data && <>
      <div className="grid gap-4 lg:grid-cols-2">
        <label>Enrolment type<select className={field} value={kind} onChange={e => {
          setKind(e.target.value === 'academic' ? 'academic' : 'community');
          setTarget(''); setYear(''); setError('');
        }}>
          {student.role === 'student' && <option value="academic">Academic</option>}
          <option value="community">Community</option>
        </select></label>
        {academic && <label>Academic year / cohort<select className={field} value={year} onChange={e => setYear(e.target.value)}>
          <option value="">Select academic year</option>
          {data.years.map(y => <option key={y.id} value={y.id}>{y.label}</option>)}
        </select></label>}
        <label className="min-w-0 lg:col-span-2">{academic ? 'Programme / semester / subjects' : 'Course / modules'}
          <select className={field} value={target} onChange={e => {setTarget(e.target.value); setError('');}}>
            <option value="">Select {academic ? 'programme and semester' : 'course'}</option>
            {data[kind].map(item => <option key={item.id} value={item.id} disabled={alreadyEnrolled(item)}>
              {item.title}{alreadyEnrolled(item) ? ' (already enrolled or completed)' : ''}
              {item.subjects.length ? ' - ' + item.subjects.join(', ') : ''}
            </option>)}
          </select>
        </label>
      </div>
      {!data[kind].length && <p>No eligible {academic ? 'academic semesters' : 'published courses'} available.</p>}
      {academic && !data.years.length && <p>No active academic year is available.</p>}
      <p className="text-slate-300">{academic
        ? 'Enrolment covers the selected programme and cohort. The selected semester becomes current.'
        : 'Enrolment covers the full course, including its permitted modules.'}</p>
      {academic && student.academic && <p className="text-amber-300">The student portal displays the most recently enrolled active programme.</p>}
      {selected && <p>{academic ? 'Semester subjects' : 'Published modules'} &middot; {selected.subjects.join(', ') || 'None currently listed'}</p>}
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      <button className="rounded-lg bg-amber-400 px-4 py-2 font-bold text-slate-950 disabled:opacity-50"
        disabled={!ready || busy} onClick={() => void confirm()}>{busy ? 'Saving...' : 'Confirm enrollment'}</button>
    </>}
  </fieldset>;
}

function AllStudents() {
  const [editing, setEditing] = useState('');
  const [notice, setNotice] = useState('');
  const { data, status, reload } = useDirectoryData<RegisteredStudent[]>(root + '/all');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [withoutActive, setWithoutActive] = useState(false);
  if (!data) return status;
  const term = search.trim().toLowerCase();
  const rows = data.filter(s => (!role || role === s.role) &&
    (!withoutActive || (!s.academic && !s.community)) &&
    [s.name, s.username, s.studentId, s.id, s.email, s.mobile, s.programme, s.department]
      .join(' ').toLowerCase().includes(term));
  return <section className={card + ' space-y-4 p-4 text-slate-100 sm:p-6'}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-xl font-bold">All Students</h2>
        <p className="mt-1 text-sm text-slate-400">{rows.length} of {data.length} registered learners. Select a name for profile details.</p>
      </div>
      <Filter value={search} change={setSearch} label="Search name, username, ID, email or phone" />
    </div>
    <div className="flex flex-wrap items-center gap-4 text-sm">
      <select className="rounded-lg border border-slate-700 bg-slate-950 p-2" aria-label="Account type"
        value={role} onChange={e => setRole(e.target.value)}>
        <option value="">All account types</option><option value="student">Academic students</option>
        <option value="user">Community learners</option>
      </select>
      <label className="flex items-center gap-2"><input className="accent-amber-400" type="checkbox"
        checked={withoutActive} onChange={e => setWithoutActive(e.target.checked)} />No active enrolments</label>
    </div>
    {notice && <p role="status" className="text-emerald-300">{notice}</p>}
    {!rows.length && <p className="py-6 text-center text-slate-400">{data.length ? 'No matching students.' : 'No registered students.'}</p>}
    <div className="divide-y divide-slate-800">{rows.map(s => {
      const enrolments = [s.academic && 'Academic', s.community && 'Community'].filter(Boolean).join(' + ');
      return <article key={s.id} className="py-3"><details className="group">
        <summary className="cursor-pointer list-none rounded-xl p-3 hover:bg-slate-800/60">
          <span className="grid items-center gap-3 text-sm [overflow-wrap:anywhere] sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1.3fr_1fr_auto]">
            <span><strong className="block">{s.name}</strong><span className="text-slate-400">@{s.username}</span></span>
            <span>{s.role === 'student' ? 'Academic' : 'Community'}
              <span className="block text-slate-400">{s.studentId ? 'ID: ' + s.studentId : 'No student ID'}</span></span>
            <span>{s.email}<span className="block text-slate-400">{s.mobile || 'No phone provided'}</span></span>
            <span className={s.status === 'active' ? 'text-emerald-300' : 'text-rose-300'}>
              <span className="capitalize">{s.status}</span>
              <span className="block text-xs text-slate-400">{enrolments ? 'Enrolled: ' + enrolments : 'Not enrolled (no active enrolments)'}</span>
            </span>
            <span className="text-xs font-semibold text-amber-400"><span className="group-open:hidden">View profile</span>
              <span className="hidden group-open:inline">Hide profile</span></span>
          </span>
        </summary>
        <StudentDetails student={s} />
      </details>
        <div className="flex flex-wrap items-center justify-between gap-3 px-3">
          <div className="min-w-0 flex-1 text-xs text-slate-300">
            {s.enrolments.map(e => <p key={e.id} className="my-1 break-words">
              <span className="capitalize">{e.kind}</span> &middot; {e.title} &middot; {e.status} &middot; {date.format(new Date(e.since))}
            </p>)}
          </div>
          {s.status !== 'active' ? <span className="text-xs text-slate-400">Account inactive</span> :
            editing !== s.id && <button className={action} onClick={() => {setNotice(''); setEditing(s.id);}}>Enroll Student</button>}
        </div>
        {editing === s.id && s.status === 'active' && <EnrolForm student={s} close={() => setEditing('')} saved={title => {
          setEditing(''); setNotice(s.name + ' enrolled in ' + title + '.'); reload();
        }} />}
      </article>;
    })}</div>
  </section>;
}

export function EnrolledStudents() {
  const [all, setAll] = useState(false);
  const tab = 'rounded-xl border px-4 py-2 text-sm font-semibold border-slate-700 text-slate-300 aria-pressed:border-amber-500/40 aria-pressed:bg-amber-500/10 aria-pressed:text-amber-400';
  return <div className="space-y-5">
    <nav aria-label="Student directory" className="flex flex-wrap gap-2">
      <button className={tab} aria-pressed={!all} onClick={() => setAll(false)}>Courses &amp; Subjects</button>
      <button className={tab} aria-pressed={all} onClick={() => setAll(true)}>All Students</button>
    </nav>
    {all ? <AllStudents /> : <CourseDirectory />}
  </div>;
}

function CourseDirectory() {
  const { data, status } = useDirectoryData<Directory>(root);
  const [selection, select] = useState<Selection>();
  const [search, setSearch] = useState('');
  const [history, setHistory] = useState(false);
  const term = search.trim().toLowerCase();
  if (selection) return <section className="space-y-5 text-slate-100">
    <button className={action} onClick={() => { select(undefined); setHistory(false); }}>
      <ArrowLeft className="mr-2 inline" size={16} />All courses
    </button>
    <div className={card + ' space-y-5 p-4 sm:p-6'}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><p className="text-sm text-slate-400">{selection.context}</p>
          <h2 className="mt-1 text-xl font-bold">{selection.title}</h2></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={history}
          onChange={e => setHistory(e.target.checked)} className="accent-amber-400" />Include inactive and completed records</label>
      </div>
      <Roster key={selection.path + history} selection={selection} history={history} />
    </div>
  </section>;
  return <section className="space-y-6 text-slate-100">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="text-2xl font-bold">Enrolled Students</h1>
        <p className="mt-1 text-sm text-slate-400">Select a course or subject to view its roster. Active counts refresh every 15 seconds.</p></div>
      <Filter value={search} change={setSearch} label="Search courses and subjects" />
    </div>
    {status}
    {data && <div className="grid items-start gap-5 xl:grid-cols-2">
      {(['academic', 'community'] as const).map(kind => {
        const academic = kind === 'academic';
        const Icon = academic ? GraduationCap : BookOpen;
        const courses = data[kind].filter(c => [c.title, c.code, ...c.children.map(s => s.title)]
          .join(' ').toLowerCase().includes(term));
        const heading = academic ? 'Academic Courses' : 'Community Courses / Subjects';
        return <div key={kind} className={card + ' min-w-0 p-4 sm:p-5'}>
          <h2 className="flex items-center gap-2 text-lg font-bold"><Icon className="text-amber-400" size={21} />{heading}</h2>
          <p className="mb-5 mt-1 text-xs text-slate-400">{academic ? 'Subjects follow the current semester across cohorts.' : 'Modules share the course enrolment list.'}</p>
          {!courses.length && <p className="text-sm text-slate-400">No courses found.</p>}
          {courses.map(course => <article key={course.id} className="border-t border-slate-800 py-3">
            <button className="flex w-full items-center justify-between gap-3 rounded-lg p-2 text-left font-semibold hover:bg-slate-800 hover:text-amber-400"
              onClick={() => select({path: '/'+kind+'/'+course.id, title: course.title, context: heading})}>
              <span>{course.title} {course.code && <span className="text-xs text-slate-400">{course.code}</span>}</span>
              <span className="shrink-0 rounded-full bg-amber-500/10 px-3 py-1 text-xs text-amber-400">{course.count} active</span>
            </button>
            {course.children.map(child => <button key={child.id}
              className="mt-1 flex w-full items-center justify-between gap-3 rounded-lg py-2 pl-5 pr-3 text-left text-sm text-slate-300 hover:bg-slate-800 hover:text-amber-400"
              onClick={() => select({path: (academic ? '/subject/' : '/module/')+child.id, title: child.title,
                context: course.title + (academic ? '' : ' / Course-wide enrolment')})}>
              {child.title}<span className="text-xs text-slate-400">{child.count}</span>
            </button>)}
          </article>)}
        </div>;
      })}
    </div>}
  </section>;
}
