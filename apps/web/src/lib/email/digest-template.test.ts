import { describe, expect, it } from "vitest";
import { escapeHtml, renderDigestEmail } from "./digest-template";

const labels = {
  subject: "Novi IT oglasi za tebe (1)",
  greeting: "Zdravo Ana,",
  intro: "Ovo su novi oglasi koji najbolje odgovaraju tvom CV-u „Java“.",
  view: "Pogledaj oglas",
  allMatches: "Svi oglasi za tebe",
  why: "Ovaj email stiže jer je uključen pregled.",
  settings: "Podešavanja",
  unsubscribe: "Odjavi se",
};
const email = {
  items: [
    {
      // Job data comes from crawled pages: it must not inject markup
      title: `Dev <script>alert(1)</script> & "QA"`,
      company: "Firma d.o.o.",
      place: "Novi Sad · Hibrid",
      score: 72,
      level: "Dobro poklapanje",
      verdict: "Dobro se uklapa.",
      url: "https://rezime.example.com/sr/jobs/dev?x=1&y=2",
    },
  ],
  labels,
  matchesUrl: "https://rezime.example.com/sr/matches",
  settingsUrl: "https://rezime.example.com/sr/settings",
  unsubscribeUrl: "https://rezime.example.com/sr/unsubscribe?u=1&s=2",
};

describe("renderDigestEmail", () => {
  const { subject, html, text } = renderDigestEmail(email);

  it("escapes job text in HTML", () => {
    expect(html).not.toContain("<script>");
    expect(html).toContain("Dev &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;QA&quot;");
    expect(html).toContain('href="https://rezime.example.com/sr/jobs/dev?x=1&amp;y=2"');
  });

  it("has the score, the links and the unsubscribe link in both parts", () => {
    expect(subject).toBe(labels.subject);
    for (const part of [html, text]) {
      expect(part).toContain("72%");
      expect(part).toContain("Odjavi se");
      expect(part).toContain("https://rezime.example.com/sr/matches");
    }
    expect(text).toContain("Odjavi se: https://rezime.example.com/sr/unsubscribe?u=1&s=2");
    expect(text).toContain("72% · Dev <script>alert(1)</script> & \"QA\" · Firma d.o.o. · Novi Sad · Hibrid");
  });

  it("escapeHtml covers the five special characters", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});
