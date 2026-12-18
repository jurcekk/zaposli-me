import { describe, expect, it } from "vitest";
import en from "@/i18n/dictionaries/en.json";
import sr from "@/i18n/dictionaries/sr.json";
import { emptyResume, exportFileName, formatRange, resumeToText, TEMPLATES } from "./document";
import { renderResumeDocx } from "./docx";
import { extractResumeFile } from "./extract";
import { renderResumePdf } from "./pdf";
import type { ResumeData } from "./schema";

const data: ResumeData = {
  ...emptyResume(),
  basics: {
    name: "Đorđe Čolić",
    headline: "Senior Java Developer",
    email: "djordje@example.com",
    phone: "+381 64 000 0000",
    location: "Niš",
    links: [{ label: "GitHub", url: "https://github.com/djordje-example" }],
    summary: "Backend inženjer sa 8 godina iskustva u Javi i Spring Boot-u.",
  },
  experience: [
    {
      company: "Šumadija Soft",
      title: "Senior Java Developer",
      location: "Kragujevac",
      start: "2020-02",
      end: null,
      current: true,
      bullets: ["Smanjio vreme odziva API-ja za 40%", "Uveo Kafka obradu događaja za 3 tima"],
    },
  ],
  education: [{ institution: "Elektronski fakultet u Nišu", degree: "Master", field: "Računarstvo", start: "2010", end: "2015" }],
  skills: [{ group: "Backend", items: ["Java", "Spring Boot", "Kafka", "PostgreSQL"] }],
  languages: [{ name: "Engleski", level: "C1" }],
};

describe("document helpers", () => {
  it("formats date ranges", () => {
    expect(formatRange("2020-02", null, true, sr.cvDocument)).toBe("02/2020 – danas");
    expect(formatRange("2010", "2015", false, en.cvDocument)).toBe("2010 – 2015");
    expect(formatRange(null, "2015-06", false, en.cvDocument)).toBe("06/2015");
  });

  it("builds plain text in print order with the CV's headings", () => {
    const text = resumeToText(data, sr.cvDocument);
    expect(text.indexOf("Profil")).toBeLessThan(text.indexOf("Radno iskustvo"));
    expect(text).toContain("• Smanjio vreme odziva API-ja za 40%");
    expect(text).toContain("Backend: Java, Spring Boot, Kafka, PostgreSQL");
    expect(text).not.toContain("Sertifikati"); // empty sections are left out
  });

  it("makes ASCII download names", () => {
    expect(exportFileName(data, "pdf")).toBe("CV-Djordje-Colic.pdf");
    expect(exportFileName(emptyResume(), "docx")).toBe("CV.docx");
  });
});

describe("export round trip", () => {
  it.each(TEMPLATES)("PDF (%s) keeps Serbian letters and reads back as one page", async (template) => {
    const pdf = await renderResumePdf(data, template, sr.cvDocument);
    const { text, facts } = await extractResumeFile(new Uint8Array(pdf));
    expect(facts).toMatchObject({ kind: "pdf", pages: 1, hasPhoto: false });
    for (const expected of ["Đorđe Čolić", "Šumadija Soft", "Radno iskustvo", "Smanjio vreme odziva API-ja za 40%", "02/2020 – danas"]) {
      // Classic and compact print headings in capitals
      expect(text.replace(/\s+/g, " ").toLowerCase()).toContain(expected.toLowerCase());
    }
  });

  it("DOCX reads back with all sections", async () => {
    const docx = await renderResumeDocx(data, "modern", en.cvDocument);
    const { text, facts } = await extractResumeFile(new Uint8Array(docx));
    expect(facts.kind).toBe("docx");
    for (const expected of ["Đorđe Čolić", "Experience", "Education", "Skills", "Uveo Kafka obradu događaja za 3 tima", "present"]) {
      expect(text).toContain(expected);
    }
  });
});
