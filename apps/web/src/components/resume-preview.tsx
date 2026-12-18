import type { CSSProperties, ReactNode } from "react";
import {
  contactItems,
  formatMonth,
  formatRange,
  joinParts,
  TEMPLATE_STYLES,
  visibleSections,
  type DocumentLabels,
  type TemplateId,
} from "@/lib/resume/document";
import type { ResumeData } from "@/lib/resume/schema";

/** HTML rendering of a CV with the same layout as the PDF export (sizes in pt, an A4 page). */
export function ResumePreview({ data, template, labels }: { data: ResumeData; template: TemplateId; labels: DocumentLabels }) {
  const s = TEMPLATE_STYLES[template];
  const show = visibleSections(data);
  const pt = (value: number) => `${value}pt`;

  const heading = (text: string): ReactNode => (
    <h2
      style={{
        color: s.accent,
        fontSize: pt(s.headingSize),
        fontWeight: 700,
        textTransform: s.headingUppercase ? "uppercase" : "none",
        letterSpacing: s.headingUppercase ? "0.04em" : undefined,
        borderBottom: s.headingRule ? `0.75pt solid ${s.accent}` : undefined,
        paddingBottom: pt(2),
        margin: `${pt(s.sectionGap)} 0 ${pt(4)}`,
      }}
    >
      {text}
    </h2>
  );
  const row: CSSProperties = { display: "flex", justifyContent: "space-between", gap: pt(8) };
  const muted: CSSProperties = { color: s.muted };

  return (
    <article
      style={{
        fontFamily: "'Noto Sans', var(--font-geist-sans), Arial, sans-serif",
        fontSize: pt(s.baseSize),
        lineHeight: s.lineHeight,
        color: s.text,
        padding: "36pt 40pt",
        background: "white",
      }}
    >
      <header>
        {data.basics.name && (
          <h1 style={{ fontSize: pt(s.nameSize), fontWeight: 700, color: s.nameAccent ? s.accent : s.text, margin: 0, lineHeight: 1.15 }}>
            {data.basics.name}
          </h1>
        )}
        {data.basics.headline && <p style={{ fontSize: pt(s.baseSize + 1.5), margin: `${pt(2)} 0 0` }}>{data.basics.headline}</p>}
        {contactItems(data).length > 0 && <p style={{ ...muted, margin: `${pt(4)} 0 0` }}>{contactItems(data).join("  ·  ")}</p>}
      </header>

      {show.summary && (
        <section>
          {heading(labels.summary)}
          <p style={{ margin: 0, whiteSpace: "pre-line" }}>{data.basics.summary}</p>
        </section>
      )}

      {show.experience && (
        <section>
          {heading(labels.experience)}
          {data.experience.map((job, index) => (
            <div key={index} style={{ marginTop: index ? pt(s.itemGap) : 0 }}>
              <div style={row}>
                <strong>{joinParts(job.title, job.company)}</strong>
                <span style={{ ...muted, whiteSpace: "nowrap" }}>{formatRange(job.start, job.end, job.current, labels)}</span>
              </div>
              {job.location && <div style={muted}>{job.location}</div>}
              {job.bullets.length > 0 && (
                <ul style={{ margin: `${pt(2)} 0 0`, paddingLeft: pt(12) }}>
                  {job.bullets.map((bullet, i) => (
                    <li key={i} style={{ listStyle: "disc" }}>
                      {bullet}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {show.projects && (
        <section>
          {heading(labels.projects)}
          {data.projects.map((project, index) => (
            <div key={index} style={{ marginTop: index ? pt(s.itemGap) : 0 }}>
              <div style={row}>
                <strong>{project.name}</strong>
                {project.url && <span style={muted}>{project.url.replace(/^https?:\/\/(www\.)?/, "")}</span>}
              </div>
              {project.description && <p style={{ margin: 0 }}>{project.description}</p>}
              {project.technologies.length > 0 && <p style={{ ...muted, margin: 0 }}>{project.technologies.join(", ")}</p>}
            </div>
          ))}
        </section>
      )}

      {show.education && (
        <section>
          {heading(labels.education)}
          {data.education.map((school, index) => (
            <div key={index} style={{ ...row, marginTop: index ? pt(s.itemGap) : 0 }}>
              <span>
                <strong>{school.institution}</strong>
                {joinParts(school.degree, school.field) && <span>, {joinParts(school.degree, school.field)}</span>}
              </span>
              <span style={{ ...muted, whiteSpace: "nowrap" }}>{formatRange(school.start, school.end, false, labels)}</span>
            </div>
          ))}
        </section>
      )}

      {show.skills && (
        <section>
          {heading(labels.skills)}
          {data.skills
            .filter((group) => group.items.length > 0)
            .map((group, index) => (
              <p key={index} style={{ margin: 0 }}>
                {group.group && <strong>{group.group}: </strong>}
                {group.items.join(", ")}
              </p>
            ))}
        </section>
      )}

      {show.languages && (
        <section>
          {heading(labels.languages)}
          <p style={{ margin: 0 }}>{data.languages.map((language) => joinParts(language.name, language.level)).join("  ·  ")}</p>
        </section>
      )}

      {show.certifications && (
        <section>
          {heading(labels.certifications)}
          {data.certifications.map((cert, index) => (
            <p key={index} style={{ margin: 0 }}>
              <strong>{cert.name}</strong>
              {joinParts(cert.issuer, formatMonth(cert.date)) && <span style={muted}> · {joinParts(cert.issuer, formatMonth(cert.date))}</span>}
            </p>
          ))}
        </section>
      )}
    </article>
  );
}
