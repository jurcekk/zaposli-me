import { describe, expect, it } from "vitest";
import { isBlockedAddress } from "./address";
import { checkUrl, FetchJobFailure, htmlToText } from "./fetch-job";
import { atsScore, resolveKeywords } from "./keywords";
import { robotsAllows } from "./robots";

describe("isBlockedAddress", () => {
  it("blocks internal ranges and allows public addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:a9fe:a9fe", "64:ff9b::7f00:1"]) {
      expect(isBlockedAddress(ip), ip).toBe(true);
    }
    for (const ip of ["93.184.216.34", "172.32.0.1", "8.8.8.8", "2606:4700::1111", "::ffff:5db8:d822"]) {
      expect(isBlockedAddress(ip), ip).toBe(false);
    }
    expect(isBlockedAddress("not-an-ip")).toBe(true);
  });
});

describe("robotsAllows", () => {
  const robots = `
User-agent: *
Disallow: /admin
Allow: /admin/public
Disallow: /*.pdf$

User-agent: zaposli-me
Disallow: /private
`;
  it("uses the group for our agent when there is one", () => {
    expect(robotsAllows(robots, "/private/x", "zaposli-me-ats-check")).toBe(false);
    expect(robotsAllows(robots, "/admin", "zaposli-me-ats-check")).toBe(true);
  });
  it("falls back to *, longest rule wins, wildcards and $ work", () => {
    expect(robotsAllows(robots, "/admin/x", "other")).toBe(false);
    expect(robotsAllows(robots, "/admin/public/job", "other")).toBe(true);
    expect(robotsAllows(robots, "/files/cv.pdf", "other")).toBe(false);
    expect(robotsAllows(robots, "/files/cv.pdf?x=1", "other")).toBe(true);
    expect(robotsAllows("", "/anything", "other")).toBe(true);
    expect(robotsAllows("User-agent: *\nDisallow:", "/x", "other")).toBe(true);
  });
});

describe("htmlToText", () => {
  it("keeps visible text with line breaks and drops scripts, styles and navigation", () => {
    const html = `<html><head><title>Java &amp; Spring – Firma</title><style>p{}</style></head><body>
      <nav>Meni</nav><h1>Java programer</h1><p>Radiš na&nbsp;backendu.</p>
      <ul><li>Java</li><li>SQL &#8211; Oracle</li></ul><script>alert(1)</script><footer>©</footer></body></html>`;
    const { title, text } = htmlToText(html);
    expect(title).toBe("Java & Spring – Firma");
    expect(text).toBe("Java programer\nRadiš na backendu.\n- Java\n- SQL – Oracle");
  });
});

describe("ATS keywords", () => {
  const cv = "Java programer. Spring Boot, SQL, Oracle. Rad na web servisima.";
  const keywords = resolveKeywords(
    [
      { keyword: "Java", importance: "must", in_cv: "yes", where: "„Java programer“" },
      { keyword: "REST API", importance: "must", in_cv: "related", where: "web servisima" },
      { keyword: "Kubernetes", importance: "nice", in_cv: "no", where: null },
      { keyword: "java", importance: "nice", in_cv: "yes", where: null },
      { keyword: "SQL", importance: "nice", in_cv: "no", where: null },
      { keyword: "Docker", importance: "must", in_cv: "yes", where: "made up" },
    ],
    cv,
  );
  it("trusts only literal matches; related experience is partial", () => {
    expect(keywords.map((k) => [k.keyword, k.found])).toEqual([
      ["REST API", "partly"],
      ["Docker", "partly"],
      ["Java", "yes"],
      ["Kubernetes", "no"],
      ["SQL", "yes"],
    ]);
  });
  it("strips quote marks from the CV quote", () => {
    expect(keywords.find((k) => k.keyword === "Java")?.where).toBe("Java programer");
  });
  it("weights must-haves double and partial matches at 40%", () => {
    // must: Docker .4*2, REST .4*2, Java 1*2 = 3.6 of 6; nice: Kubernetes 0, SQL 1 = 1 of 2
    expect(atsScore(keywords)).toBe(Math.round((100 * 4.6) / 8));
    expect(atsScore([])).toBe(0);
  });
});

describe("checkUrl", () => {
  const code = (url: string) => {
    try {
      checkUrl(url);
      return "ok";
    } catch (error) {
      return (error as FetchJobFailure).code;
    }
  };
  it("blocks internal IP addresses written in any form", () => {
    for (const url of ["http://169.254.169.254/latest/meta-data", "http://127.0.0.1/", "http://[::1]/", "http://2130706433/", "http://0x7f.1/", "http://10.0.0.5/x", "http://[::ffff:127.0.0.1]/"]) {
      expect(code(url), url).toBe("blocked");
    }
  });
  it("rejects other schemes, ports, credentials and LinkedIn", () => {
    expect(code("ftp://example.com/x")).toBe("invalid_url");
    expect(code("http://example.com:8080/x")).toBe("invalid_url");
    expect(code("https://user:pass@example.com/")).toBe("invalid_url");
    expect(code("not a url")).toBe("invalid_url");
    expect(code("https://rs.linkedin.com/jobs/view/1")).toBe("linkedin");
  });
  it("accepts public hosts (names are checked again at connect time)", () => {
    expect(code("https://example.com/jobs/1")).toBe("ok");
    expect(code("http://93.184.216.34/")).toBe("ok");
  });
});
