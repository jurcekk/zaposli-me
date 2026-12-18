import { describe, expect, it } from "vitest";
import { renderReminderEmail } from "./reminder-template";

describe("renderReminderEmail", () => {
  it("escapes the person's notes and lists each application", () => {
    const { html, text } = renderReminderEmail({
      items: [{ title: "Dev <QA>", company: "Firma", status: "Intervju", notes: "Pitati za <b>platu</b>" }],
      labels: { subject: "S", greeting: "Zdravo,", intro: "Danas:", open: "Otvori", why: "Zašto", settings: "Podešavanja" },
      trackerUrl: "https://rezime.example.com/sr/tracker",
      settingsUrl: "https://rezime.example.com/sr/settings",
    });
    expect(html).toContain("Dev &lt;QA&gt;");
    expect(html).toContain("Pitati za &lt;b&gt;platu&lt;/b&gt;");
    expect(html).not.toContain("<b>platu");
    expect(text).toContain("Dev <QA> · Firma · Intervju");
    expect(text).toContain("Otvori: https://rezime.example.com/sr/tracker");
  });
});
