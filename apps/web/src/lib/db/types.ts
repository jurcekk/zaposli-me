/**
 * Rows as the app reads them (lib/db/sqlite.ts converts JSON, 0/1 and vector columns). The schema is
 * db/migrations/*.sql; keep these in step with it. Times are ISO 8601 strings in UTC.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type JobCategory =
  | "frontend" | "backend" | "fullstack" | "mobile" | "devops_cloud" | "data" | "ml_ai"
  | "qa" | "security" | "embedded" | "game_dev" | "product_project" | "design_ux" | "other_tech";
export type Seniority = "intern" | "junior" | "mid" | "senior" | "lead" | "unknown";
export type WorkMode = "onsite" | "hybrid" | "remote";
export type CompanyStatus = "suggested" | "approved" | "excluded";
export type ApplicationStatus = "saved" | "applied" | "interview" | "offer" | "rejected";

export type CompanyRow = {
  id: string;
  name: string;
  slug: string;
  website: string | null;
  careers_url: string | null;
  careers_url_source: string | null;
  source: string | null;
  source_url: string | null;
  status: CompanyStatus;
  careers_hash: string | null;
  careers_checked_at: string | null;
  careers_searched_at: string | null;
  careers_error: string | null;
  profile_checked_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type JobRow = {
  id: string;
  slug: string;
  title: string;
  company_id: string | null;
  company_name: string;
  category: JobCategory;
  seniority: Seniority;
  technologies: string[];
  cities: string[];
  work_mode: WorkMode | null;
  remote_abroad: boolean;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_period: string | null;
  salary_type: string | null;
  language: string;
  summary: string | null;
  requirements: string[];
  nice_to_have: string[];
  responsibilities: string[];
  benefits: string[];
  posted_at: string | null;
  valid_through: string | null;
  first_seen_at: string;
  last_seen_at: string;
  is_active: boolean;
  is_hidden: boolean;
  missed_runs: number;
  fingerprint: string;
  search_text: string;
  embedding: Float32Array | null;
  created_at: string;
  updated_at: string;
};

export type JobLinkRow = {
  id: string;
  job_id: string;
  source: string;
  url: string;
  external_id: string | null;
  first_seen_at: string;
  last_seen_at: string;
};

export type CrawlRunRow = {
  id: string;
  source: string;
  started_at: string;
  finished_at: string | null;
  status: string;
  stats: Json;
  error: string | null;
};

export type ProfileRow = {
  id: 1;
  target_role: string | null;
  target_categories: JobCategory[];
  target_seniority: Seniority | null;
  target_embedding: Float32Array | null;
  preferred_cities: string[];
  preferred_work_modes: WorkMode[];
  open_to_remote_abroad: boolean;
  /** Where the crawler reads jobs; null until the person chooses (then all sources) */
  crawl_sources: string[] | null;
  created_at: string;
  updated_at: string;
};

export type ResumeRow = {
  id: string;
  title: string | null;
  source: string;
  file_path: string | null;
  file_type: string | null;
  language: string | null;
  raw_text: string | null;
  data: Json;
  template: string;
  is_primary: boolean;
  role_category: JobCategory | null;
  seniority: Seniority | null;
  file_facts: Json;
  embedding: Float32Array | null;
  created_at: string;
  updated_at: string;
};

export type ResumeVersionRow = {
  id: string;
  resume_id: string;
  job_id: string | null;
  job_title: string | null;
  data: Json;
  changes: Json;
  language: string | null;
  template: string;
  created_at: string;
  updated_at: string;
};

export type ResumeReviewRow = {
  id: string;
  resume_id: string;
  overall: number;
  categories: Json;
  suggestions: Json;
  strengths: Json;
  checks: Json;
  model: string | null;
  locale: string | null;
  created_at: string;
};

export type MatchRow = {
  id: string;
  resume_id: string;
  job_id: string;
  score: number;
  similarity: number | null;
  explanation: Json;
  created_at: string;
};

export type CoverLetterRow = {
  id: string;
  resume_id: string | null;
  job_id: string | null;
  job_title: string | null;
  company_name: string | null;
  language: string;
  tone: string;
  length: string;
  content: string;
  /** The ATS check of the same pasted posting */
  ats_check_id: string | null;
  /** The pasted posting, for letters without a job_id */
  job_text: string | null;
  source_url: string | null;
  created_at: string;
  updated_at: string;
};

export type ApplicationRow = {
  id: string;
  job_id: string | null;
  title: string;
  company_name: string;
  url: string | null;
  status: ApplicationStatus;
  position: number;
  notes: string | null;
  applied_at: string | null;
  remind_at: string | null;
  resume_version_id: string | null;
  cover_letter_id: string | null;
  created_at: string;
  updated_at: string;
};

export type AtsCheckRow = {
  id: string;
  resume_id: string | null;
  source_url: string | null;
  job_title: string | null;
  company_name: string | null;
  job_text: string;
  score: number;
  result: Json;
  created_at: string;
};
