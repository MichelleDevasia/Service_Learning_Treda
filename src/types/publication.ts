export interface Publication {
  id: string;
  kind: 'Journal' | 'Newsletter';
  title: string;
  issue: string;
  description: string;
  filename: string | null;
  published_at: string | null;
}
