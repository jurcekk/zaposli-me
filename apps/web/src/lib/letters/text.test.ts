import { describe, expect, it } from "vitest";
import { detectLanguage, joinParagraphs, letterFileName, splitParagraphs } from "./text";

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
  it("tells the posting's language by its function words", () => {
    expect(detectLanguage("Tražimo React developera za rad u Beogradu. Nudimo rad od kuće i tim koji pomaže.")).toBe("sr");
    expect(detectLanguage("We are looking for a React developer to join our team in Belgrade. You will work with the backend.")).toBe("en");
    // Technologies and the company's name don't count
    expect(detectLanguage("Senior Java Developer, Spring Boot, Docker, Kubernetes. Iskustvo sa Javom je obavezno, a poznavanje AWS-a prednost.")).toBe("sr");
  });
});
