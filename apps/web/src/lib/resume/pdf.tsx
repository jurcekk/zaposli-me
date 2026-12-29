import "server-only";
import path from "node:path";
import { Document, Font, Page, renderToBuffer, Text, View } from "@react-pdf/renderer";
import {
  contactItems,
  formatMonth,
  formatRange,
  joinParts,
  TEMPLATE_STYLES,
  visibleSections,
  type DocumentLabels,
  type TemplateId,
  type TemplateStyle,
} from "./document";
import type { ResumeData } from "./schema";

// PDF's built-in Helvetica has no č, ć or đ, so the export embeds Noto Sans (SIL OFL, see the folder).
// next.config.ts traces these files into the server bundle.
const FONT_DIR = path.join(process.cwd(), "src/assets/fonts");
const FAMILY = "Noto Sans";
let fontsRegistered = false;

function registerFonts() {
  if (fontsRegistered) return;
  Font.register({
    family: FAMILY,
    fonts: [
      { src: path.join(FONT_DIR, "NotoSans-Regular.ttf") },
      { src: path.join(FONT_DIR, "NotoSans-Bold.ttf"), fontWeight: 700 },
      { src: path.join(FONT_DIR, "NotoSans-Italic.ttf"), fontStyle: "italic" },
    ],
  });
  Font.registerHyphenationCallback((word) => [word]); // don't split words (names, technologies)
  fontsRegistered = true;
}

function Heading({ s, children }: { s: TemplateStyle; children: string }) {
  return (
    <Text
      minPresenceAhead={40}
      style={{
        color: s.accent,
        fontSize: s.headingSize,
        fontWeight: 700,
        textTransform: s.headingUppercase ? "uppercase" : "none",
        letterSpacing: s.headingUppercase ? 0.4 : 0,
        borderBottomWidth: s.headingRule ? 0.75 : 0,
        borderBottomColor: s.accent,
        paddingBottom: 2,
        marginTop: s.sectionGap,
        marginBottom: 4,
      }}
    >
      {children}
    </Text>
  );
}

function ResumePdf({ data, template, labels }: { data: ResumeData; template: TemplateId; labels: DocumentLabels }) {
  const s = TEMPLATE_STYLES[template];
  const show = visibleSections(data);
  const muted = { color: s.muted };
  const row = { flexDirection: "row" as const, justifyContent: "space-between" as const, gap: 8 };

  return (
    <Document title={data.basics.name ?? "CV"} author={data.basics.name ?? undefined} creator="zaposli-me" producer="zaposli-me">
      <Page size="A4" style={{ fontFamily: FAMILY, fontSize: s.baseSize, lineHeight: s.lineHeight, color: s.text, paddingVertical: 36, paddingHorizontal: 40 }}>
        <View>
          {data.basics.name && (
            <Text style={{ fontSize: s.nameSize, fontWeight: 700, color: s.nameAccent ? s.accent : s.text, lineHeight: 1.15 }}>
              {data.basics.name}
            </Text>
          )}
          {data.basics.headline && <Text style={{ fontSize: s.baseSize + 1.5, marginTop: 2 }}>{data.basics.headline}</Text>}
          {contactItems(data).length > 0 && (
            // One text per item, so a line breaks between items and never inside a link
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 4 }}>
              {contactItems(data).map((item, i, all) => (
                <Text key={i} style={muted}>
                  {item}
                  {i < all.length - 1 ? "  ·  " : ""}
                </Text>
              ))}
            </View>
          )}
        </View>

        {show.summary && (
          <View>
            <Heading s={s}>{labels.summary}</Heading>
            <Text>{data.basics.summary}</Text>
          </View>
        )}

        {show.experience && (
          <View>
            <Heading s={s}>{labels.experience}</Heading>
            {data.experience.map((job, index) => (
              <View key={index} wrap={job.bullets.length > 6} style={{ marginTop: index ? s.itemGap : 0 }}>
                <View style={row}>
                  <Text style={{ fontWeight: 700, flexShrink: 1 }}>{joinParts(job.title, job.company)}</Text>
                  <Text style={muted}>{formatRange(job.start, job.end, job.current, labels)}</Text>
                </View>
                {job.location && <Text style={muted}>{job.location}</Text>}
                {job.bullets.map((bullet, i) => (
                  <View key={i} style={{ flexDirection: "row", marginTop: i ? 1 : 2, paddingLeft: 4 }}>
                    <Text style={{ width: 9 }}>•</Text>
                    <Text style={{ flex: 1 }}>{bullet}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        )}

        {show.projects && (
          <View>
            <Heading s={s}>{labels.projects}</Heading>
            {data.projects.map((project, index) => (
              <View key={index} wrap={false} style={{ marginTop: index ? s.itemGap : 0 }}>
                <View style={row}>
                  <Text style={{ fontWeight: 700 }}>{project.name}</Text>
                  {project.url && <Text style={muted}>{project.url.replace(/^https?:\/\/(www\.)?/, "")}</Text>}
                </View>
                {project.description && <Text>{project.description}</Text>}
                {project.technologies.length > 0 && <Text style={muted}>{project.technologies.join(", ")}</Text>}
              </View>
            ))}
          </View>
        )}

        {show.education && (
          <View>
            <Heading s={s}>{labels.education}</Heading>
            {data.education.map((school, index) => (
              <View key={index} wrap={false} style={{ ...row, marginTop: index ? s.itemGap : 0 }}>
                <Text style={{ flexShrink: 1 }}>
                  <Text style={{ fontWeight: 700 }}>{school.institution}</Text>
                  {joinParts(school.degree, school.field) ? `, ${joinParts(school.degree, school.field)}` : ""}
                </Text>
                <Text style={muted}>{formatRange(school.start, school.end, false, labels)}</Text>
              </View>
            ))}
          </View>
        )}

        {show.skills && (
          <View>
            <Heading s={s}>{labels.skills}</Heading>
            {data.skills
              .filter((group) => group.items.length > 0)
              .map((group, index) => (
                <Text key={index}>
                  {group.group ? <Text style={{ fontWeight: 700 }}>{group.group}: </Text> : null}
                  {group.items.join(", ")}
                </Text>
              ))}
          </View>
        )}

        {show.languages && (
          <View>
            <Heading s={s}>{labels.languages}</Heading>
            <Text>{data.languages.map((language) => joinParts(language.name, language.level)).join("  ·  ")}</Text>
          </View>
        )}

        {show.certifications && (
          <View>
            <Heading s={s}>{labels.certifications}</Heading>
            {data.certifications.map((cert, index) => (
              <Text key={index}>
                <Text style={{ fontWeight: 700 }}>{cert.name}</Text>
                {joinParts(cert.issuer, formatMonth(cert.date)) ? (
                  <Text style={muted}> · {joinParts(cert.issuer, formatMonth(cert.date))}</Text>
                ) : null}
              </Text>
            ))}
          </View>
        )}
      </Page>
    </Document>
  );
}

export async function renderResumePdf(data: ResumeData, template: TemplateId, labels: DocumentLabels): Promise<Buffer> {
  registerFonts();
  return renderToBuffer(<ResumePdf data={data} template={template} labels={labels} />);
}
