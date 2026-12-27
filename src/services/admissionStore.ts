export type DurationUnit = 'months' | 'years';
export type AdmissionStatus = 'Active' | 'Expiring Soon' | 'Expired';

export interface AdmissionConfig {
  defaultDurationValue: number;
  defaultDurationUnit: DurationUnit;
}

export interface StudentAdmissionRecord {
  id: string;
  name: string;
  email: string;
  program: string;
  accountStatus?: string;
  expired?: boolean;
  scheduled?: boolean;
  startDate: string; // YYYY-MM-DD
  durationValue: number;
  durationUnit: DurationUnit;
  expiryDate: string; // YYYY-MM-DD
}

const CONFIG_STORAGE_KEY = 'treda_admission_config_v1';
const ADMISSIONS_STORAGE_KEY = 'treda_student_admissions_v1';

const DEFAULT_CONFIG: AdmissionConfig = {
  defaultDurationValue: 1,
  defaultDurationUnit: 'years',
};

export function calculateExpiryDate(
  startDate: string,
  durationValue: number,
  durationUnit: DurationUnit
): string {
  const date = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return startDate;

  const safeValue = Math.max(1, Math.floor(durationValue));
  const dayOfMonth = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + safeValue * (durationUnit === 'years' ? 12 : 1));
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(dayOfMonth, last));

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDaysRemaining(expiryDate: string, now: Date = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const expiry = new Date(`${expiryDate}T00:00:00`);
  if (Number.isNaN(expiry.getTime())) return 0;
  const diffMs = expiry.getTime() - today.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function getAdmissionStatus(expiryDate: string, now: Date = new Date()): AdmissionStatus {
  const days = getDaysRemaining(expiryDate, now);
  if (days < 0) return 'Expired';
  if (days <= 30) return 'Expiring Soon';
  return 'Active';
}

function buildSeedAdmissions(): StudentAdmissionRecord[] {
  const now = new Date();
  const fmt = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const activeStart = new Date(now.getFullYear(), now.getMonth() - 2, now.getDate());
  const expiringStart = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate() + 15);
  const expiredStart = new Date(now.getFullYear() - 2, now.getMonth(), now.getDate());

  const s1 = fmt(activeStart);
  const s2 = fmt(expiringStart);
  const s3 = fmt(expiredStart);

  return [
    {
      id: 'adm_stu_01',
      name: 'Sr. Maria Joseph',
      email: 'maria.joseph@treda.org',
      program: 'MSW — Master of Social Work',
      startDate: s1,
      durationValue: 1,
      durationUnit: 'years',
      expiryDate: calculateExpiryDate(s1, 1, 'years'),
    },
    {
      id: 'adm_stu_02',
      name: 'Fr. Thomas Mathew',
      email: 'thomas.mathew@treda.org',
      program: 'MSW — Master of Social Work',
      startDate: s2,
      durationValue: 1,
      durationUnit: 'years',
      expiryDate: calculateExpiryDate(s2, 1, 'years'),
    },
    {
      id: 'adm_stu_03',
      name: 'Anita Sharma',
      email: 'learner@treda.org',
      program: 'Diploma in Pastoral Counselling',
      startDate: s3,
      durationValue: 12,
      durationUnit: 'months',
      expiryDate: calculateExpiryDate(s3, 12, 'months'),
    },
  ];
}

export function loadAdmissionConfig(): AdmissionConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as AdmissionConfig;
    if (parsed && typeof parsed.defaultDurationValue === 'number') {
      return parsed;
    }
    return DEFAULT_CONFIG;
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveAdmissionConfig(config: AdmissionConfig): void {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadStudentAdmissions(): StudentAdmissionRecord[] {
  try {
    const raw = localStorage.getItem(ADMISSIONS_STORAGE_KEY);
    if (!raw) {
      const seed = buildSeedAdmissions();
      saveStudentAdmissions(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as StudentAdmissionRecord[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : buildSeedAdmissions();
  } catch {
    return buildSeedAdmissions();
  }
}

export function saveStudentAdmissions(records: StudentAdmissionRecord[]): void {
  try {
    localStorage.setItem(ADMISSIONS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

export function updateStudentAdmission(
  updated: StudentAdmissionRecord
): StudentAdmissionRecord[] {
  const records = loadStudentAdmissions().map((rec) =>
    rec.id === updated.id ? updated : rec
  );
  saveStudentAdmissions(records);
  return records;
}

export function isStudentAdmissionExpired(email?: string): {
  expired: boolean;
  record?: StudentAdmissionRecord;
} {
  if (!email) return { expired: false };
  const normalized = email.trim().toLowerCase();
  const record = loadStudentAdmissions().find(
    (r) => r.email.trim().toLowerCase() === normalized
  );
  if (!record) return { expired: false };
  return {
    expired: getAdmissionStatus(record.expiryDate) === 'Expired',
    record,
  };
}
