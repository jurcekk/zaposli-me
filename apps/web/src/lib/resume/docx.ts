import "server-only";
import {
  AlignmentType,
  BorderStyle,
  Document,
  LevelFormat,
  Packer,
  Paragraph,
  TabStopType,
  TextRun,
  type IParagraphOptions,
} from "docx";
import {
  contactItems,
  formatMonth,
  formatRange,
  joinParts,
  TEMPLATE_STYLES,
  visibleSections,
  type DocumentLabels,
  type TemplateId,
} from "./document";
import type { ResumeData } from "./schema";

// A4 in twentieths of a point; dates sit on a right tab stop at the right margin
const PAGE = { width: 11906, height: 16838 };
const MARGIN = { vertical: 720, horizontal: 800 };
const RIGHT_TAB = PAGE.width - 2 * MARGIN.horizontal;
const FONT = "Calibri"; // installed with Word everywhere; recruiters often edit or re-save DOCX files

export async function renderResumeDocx(data: ResumeData, template: TemplateId, labels: DocumentLabels): Promise<Buffer> {
  const s = TEMPLATE_STYLES[template];
  const show = visibleSections(data);
  const color = (hex: string) => hex.replace("#", "");
  const half = (pt: number) => Math.round(pt * 2); // font sizes are in half-points
  const twips = (pt: number) => Math.round(pt * 20);
  const muted = { color: color(s.muted) };
  const children: Paragraph[] = [];

  const heading = (text: string) =>
    children.push(
      new Paragraph({
        keepNext: true,
        spacing: { before: twips(s.sectionGap), after: twips(4) },
        border: s.headingRule ? { bottom: { color: color(s.accent), space: 1, style: BorderStyle.SINGLE, size: 6 } } : undefined,
        children: [new TextRun({ text, bold: true, color: color(s.accent), size: half(s.headingSize), allCaps: s.headingUppercase })],
      }),
    );
  const withDate = (left: TextRun[], date: string, options: IParagraphOptions = {}) =>
    new Paragraph({
      ...options,
      tabStops: [{ type: TabStopType.RIGHT, position: RIGHT_TAB }],
      children: [...left, ...(date ? [new TextRun({ text: `\t${date}`, ...muted })] : [])],
    });
  const gap = (index: number) => ({ spacing: { before: index ? twips(s.itemGap) : 0 } });

  if (data.basics.name) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: data.basics.name, bold: true, size: half(s.nameSize), color: color(s.nameAccent ? s.accent : s.text) })],
      }),
    );
  }
  if (data.basics.headline) {
    children.push(new Paragraph({ children: [new TextRun({ text: data.basics.headline, size: half(s.baseSize + 1.5) })] }));
  }
  if (contactItems(data).length) {
    children.push(new Paragraph({ spacing: { before: twips(3) }, children: [new TextRun({ text: contactItems(data).join("  ·  "), ...muted })] }));
  }

  if (show.summary) {
    heading(labels.summary);
    children.push(new Paragraph({ children: [new TextRun(data.basics.summary ?? "")] }));
  }

  if (show.experience) {
    heading(labels.experience);
    data.experience.forEach((job, index) => {
      children.push(
        withDate([new TextRun({ text: joinParts(job.title, job.company), bold: true })], formatRange(job.start, job.end, job.current, labels), {
          ...gap(index),
          keepNext: true,
        }),
      );
      if (job.location) children.push(new Paragraph({ children: [new TextRun({ text: job.location, ...muted })] }));
      for (const bullet of job.bullets) {
        children.push(new Paragraph({ numbering: { reference: "bullets", level: 0 }, children: [new TextRun(bullet)] }));
      }
    });
  }

  if (show.projects) {
    heading(labels.projects);
    data.projects.forEach((project, index) => {
      children.push(
        withDate([new TextRun({ text: project.name, bold: true })], project.url?.replace(/^https?:\/\/(www\.)?/, "") ?? "", gap(index)),
      );
      if (project.description) children.push(new Paragraph({ children: [new TextRun(project.description)] }));
      if (project.technologies.length) {
        children.push(new Paragraph({ children: [new TextRun({ text: project.technologies.join(", "), ...muted })] }));
      }
    });
  }

  if (show.education) {
    heading(labels.education);
    data.education.forEach((school, index) => {
      const detail = joinParts(school.degree, school.field);
      children.push(
        withDate(
          [new TextRun({ text: school.institution, bold: true }), ...(detail ? [new TextRun(`, ${detail}`)] : [])],
          formatRange(school.start, school.end, false, labels),
          gap(index),
        ),
      );
    });
  }

  if (show.skills) {
    heading(labels.skills);
    for (const group of data.skills.filter((g) => g.items.length > 0)) {
      children.push(
        new Paragraph({
          children: [...(group.group ? [new TextRun({ text: `${group.group}: `, bold: true })] : []), new TextRun(group.items.join(", "))],
        }),
      );
    }
  }

  if (show.languages) {
    heading(labels.languages);
    children.push(new Paragraph({ children: [new TextRun(data.languages.map((l) => joinParts(l.name, l.level)).join("  ·  "))] }));
  }

  if (show.certifications) {
    heading(labels.certifications);
    for (const cert of data.certifications) {
      const detail = joinParts(cert.issuer, formatMonth(cert.date));
      children.push(
        new Paragraph({
          children: [new TextRun({ text: cert.name, bold: true }), ...(detail ? [new TextRun({ text: ` · ${detail}`, ...muted })] : [])],
        }),
      );
    }
  }

  const document = new Document({
    creator: "zaposli-me",
    title: data.basics.name ?? "CV",
    styles: {
      default: {
        document: {
          run: { font: FONT, size: half(s.baseSize), color: color(s.text) },
          paragraph: { spacing: { line: Math.round(240 * s.lineHeight) } },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: "bullets",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 300, hanging: 200 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: PAGE,
            margin: { top: MARGIN.vertical, bottom: MARGIN.vertical, left: MARGIN.horizontal, right: MARGIN.horizontal },
          },
        },
        children,
      },
    ],
  });
  return Packer.toBuffer(document);
}
