import { describe, expect, it } from "vitest";
import { joinParagraphs, letterFileName, splitParagraphs } from "./text";

describe("cover letter text", () => {
  it("splits on blank lines and keeps line breaks inside a paragraph", () => {
    const content = "Poštovani,\r\n\r\nPrvi pasus.\n  \nSrdačan pozdrav,\nAna Đurić\n\n\n";
    expect(splitParagraphs(content)).toEqual(["Poštovani,", "Prvi pasus.", "Srdačan pozdrav,\nAna Đurić"]);
    expect(splitParagraphs(joinParagraphs(["  a ", "", "b\nc"]))).toEqual(["a", "b\nc"]);
  });
  it("builds an ASCII file name", () => {
    expect(letterFileName("Ana Đurić", "Bosch Srbija d.o.o.")).toBe("Pismo-Ana-Djuric-Bosch-Srbija-d-o-o.docx");
    expect(letterFileName(null, null)).toBe("Pismo.docx");
  });
});
