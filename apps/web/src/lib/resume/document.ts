import type { ResumeData } from "./schema";

/**
 * What every CV renderer shares: templates, section order, labels and formatting. The HTML preview,
 * the PDF and the DOCX export all render from these, so they look alike. Templates are single-column
 * on purpose: applicant tracking systems read columns and tables poorly.
 */

export const TEMPLATES = ["classic", "modern", "compact"] as const;
export type TemplateId = (typeof TEMPLATES)[number];

export type TemplateStyle = {
  accent: string;
  text: string;
  muted: string;
  baseSize: number; // pt
  nameSize: number;
  headingSize: number;
  headingUppercase: boolean;
  headingRule: boolean;
  nameAccent: boolean;
  sectionGap: number; // pt
  itemGap: number;
  lineHeight: number;
};

export const TEMPLATE_STYLES: Record<TemplateId, TemplateStyle> = {
  classic: {
    accent: "#1f2937", text: "#111827", muted: "#4b5563", baseSize: 10, nameSize: 22, headingSize: 11,
    headingUppercase: true, headingRule: true, nameAccent: false, sectionGap: 12, itemGap: 7, lineHeight: 1.35,
  },
  modern: {
    accent: "#4338ca", text: "#111827", muted: "#4b5563", baseSize: 10, nameSize: 24, headingSize: 12,
    headingUppercase: false, headingRule: true, nameAccent: true, sectionGap: 13, itemGap: 7, lineHeight: 1.4,
  },
  compact: {
    accent: "#0f766e", text: "#111827", muted: "#4b5563", baseSize: 9, nameSize: 18, headingSize: 9.5,
    headingUppercase: true, headingRule: false, nameAccent: false, sectionGap: 8, itemGap: 5, lineHeight: 1.3,
  },
};

export function isTemplate(value: unknown): value is TemplateId {
  return typeof value === "string" && (TEMPLATES as readonly string[]).includes(value);
}

/** Section headings inside the CV, in the CV's own language (dictionaries: cvDocument). */
export type DocumentLabels = {
  summary: string;
  experience: string;
  education: string;
  skills: string;
  projects: string;
  languages: string;
  certifications: string;
  present: string;
};

/** "2021-03" -> "03/2021"; "2021" stays. */
export function formatMonth(value: string | null): string {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})/.exec(value.trim());
  return match ? `${match[2]}/${match[1]}` : value.trim();
}

export function formatRange(start: string | null, end: string | null, current: boolean, labels: DocumentLabels): string {
  const from = formatMonth(start);
  const to = current ? labels.present : formatMonth(end);
  if (from && to) return `${from} – ${to}`;
  return from || to;
}

export function contactItems(data: ResumeData): string[] {
  const { basics } = data;
  return [basics.location, basics.email, basics.phone, ...basics.links.map((link) => link.url.replace(/^https?:\/\/(www\.)?/, ""))]
    .map((item) => item?.trim())
    .filter((item): item is string => Boolean(item));
}

export function joinParts(...parts: (string | null | undefined)[]): string {
  return parts.map((part) => part?.trim()).filter(Boolean).join(", ");
}

/** Sections in print order, each present only when it has content. */
export function visibleSections(data: ResumeData) {
  return {
    summary: Boolean(data.basics.summary?.trim()),
    experience: data.experience.length > 0,
    projects: data.projects.length > 0,
    education: data.education.length > 0,
    skills: data.skills.some((group) => group.items.length > 0),
    languages: data.languages.length > 0,
    certifications: data.certifications.length > 0,
  };
}

/** Plain text of a CV in print order: what the review and job matching read for CVs made in the editor. */
export function resumeToText(data: ResumeData, labels: DocumentLabels): string {
  const show = visibleSections(data);
  const lines: string[] = [data.basics.name ?? "", data.basics.headline ?? "", contactItems(data).join(" · ")];
  if (show.summary) lines.push("", labels.summary, data.basics.summary ?? "");
  if (show.experience) {
    lines.push("", labels.experience);
    for (const job of data.experience) {
      lines.push(`${job.title} — ${joinParts(job.company, job.location)} (${formatRange(job.start, job.end, job.current, labels)})`);
      lines.push(...job.bullets.map((bullet) => `• ${bullet}`));
    }
  }
  if (show.projects) {
    lines.push("", labels.projects);
    for (const project of data.projects) {
      lines.push(`${project.name}${project.url ? ` (${project.url})` : ""}`);
      if (project.description) lines.push(project.description);
      if (project.technologies.length) lines.push(project.technologies.join(", "));
    }
  }
  if (show.education) {
    lines.push("", labels.education);
    for (const school of data.education) {
      lines.push(`${joinParts(school.degree, school.field)} — ${school.institution} (${formatRange(school.start, school.end, false, labels)})`);
    }
  }
  if (show.skills) {
    lines.push("", labels.skills);
    for (const group of data.skills) lines.push(`${group.group ? `${group.group}: ` : ""}${group.items.join(", ")}`);
  }
  if (show.languages) lines.push("", labels.languages, data.languages.map((l) => joinParts(l.name, l.level)).join("; "));
  if (show.certifications) {
    lines.push("", labels.certifications);
    for (const cert of data.certifications) lines.push(joinParts(cert.name, cert.issuer, formatMonth(cert.date)));
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function emptyResume(): ResumeData {
  return {
    basics: { name: null, headline: null, email: null, phone: null, location: null, links: [], summary: null },
    experience: [],
    education: [],
    skills: [],
    projects: [],
    languages: [],
    certifications: [],
  };
}

/** File name for downloads: "CV-Ana-Petrovic.pdf". */
export function exportFileName(data: ResumeData, extension: "pdf" | "docx"): string {
  const name = (data.basics.name ?? "")
    .replace(/đ/g, "dj")
    .replace(/Đ/g, "Dj")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `CV${name ? `-${name}` : ""}.${extension}`;
}
