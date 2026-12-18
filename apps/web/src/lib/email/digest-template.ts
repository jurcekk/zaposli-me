/** The job digest email as HTML (table layout, inline styles, for email clients) and plain text. */

export type DigestItem = {
  title: string;
  company: string;
  place: string;
  score: number;
  level: string;
  verdict: string;
  url: string;
};

export type DigestLabels = {
  subject: string;
  greeting: string;
  intro: string;
  view: string;
  allMatches: string;
  why: string;
  settings: string;
  unsubscribe: string;
};

export type DigestEmail = {
  items: DigestItem[];
  labels: DigestLabels;
  matchesUrl: string;
  settingsUrl: string;
  unsubscribeUrl: string;
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function scoreColors(score: number): { bg: string; fg: string } {
  if (score >= 70) return { bg: "#ecfdf5", fg: "#047857" };
  if (score >= 50) return { bg: "#fffbeb", fg: "#b45309" };
  return { bg: "#f1f5f9", fg: "#475569" };
}

const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

export function renderDigestEmail({ items, labels, matchesUrl, settingsUrl, unsubscribeUrl }: DigestEmail) {
  const e = escapeHtml;
  const rows = items
    .map((item) => {
      const colors = scoreColors(item.score);
      return `<tr><td style="padding:16px 0;border-top:1px solid #e2e8f0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    <td style="${FONT}vertical-align:top;">
      <a href="${e(item.url)}" style="color:#0f172a;font-size:16px;font-weight:600;text-decoration:none;">${e(item.title)}</a>
      <div style="color:#475569;font-size:14px;margin-top:2px;">${e(item.company)}${item.place ? ` · ${e(item.place)}` : ""}</div>
    </td>
    <td style="${FONT}vertical-align:top;text-align:right;white-space:nowrap;padding-left:12px;">
      <span style="display:inline-block;background:${colors.bg};color:${colors.fg};font-size:13px;font-weight:700;padding:3px 9px;border-radius:999px;">${item.score}%</span>
      <div style="color:#64748b;font-size:12px;margin-top:4px;">${e(item.level)}</div>
    </td>
  </tr></table>
  <p style="${FONT}color:#334155;font-size:14px;line-height:1.5;margin:8px 0 6px;">${e(item.verdict)}</p>
  <a href="${e(item.url)}" style="${FONT}color:#4338ca;font-size:14px;font-weight:600;text-decoration:none;">${e(labels.view)} →</a>
</td></tr>`;
    })
    .join("\n");

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(labels.subject)}</title></head>
<body style="margin:0;padding:0;background:#f8fafc;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;">
<tr><td style="padding:24px 24px 8px;${FONT}">
  <div style="color:#4338ca;font-size:20px;font-weight:700;">rezime</div>
  <p style="color:#0f172a;font-size:15px;margin:16px 0 4px;">${e(labels.greeting)}</p>
  <p style="color:#334155;font-size:15px;line-height:1.5;margin:0;">${e(labels.intro)}</p>
</td></tr>
<tr><td style="padding:8px 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${rows}
</table></td></tr>
<tr><td style="padding:8px 24px 24px;${FONT}">
  <a href="${e(matchesUrl)}" style="display:inline-block;background:#4f46e5;color:#ffffff;font-size:14px;font-weight:600;padding:10px 16px;border-radius:6px;text-decoration:none;">${e(labels.allMatches)}</a>
</td></tr>
</table>
<p style="${FONT}color:#64748b;font-size:12px;line-height:1.5;max-width:600px;margin:16px auto 0;">
  ${e(labels.why)}<br>
  <a href="${e(settingsUrl)}" style="color:#64748b;">${e(labels.settings)}</a> · <a href="${e(unsubscribeUrl)}" style="color:#64748b;">${e(labels.unsubscribe)}</a>
</p>
</td></tr></table>
</body></html>`;

  const text = [
    labels.greeting,
    "",
    labels.intro,
    "",
    ...items.flatMap((item) => [
      `${item.score}% · ${item.title} · ${item.company}${item.place ? ` · ${item.place}` : ""}`,
      item.verdict,
      item.url,
      "",
    ]),
    `${labels.allMatches}: ${matchesUrl}`,
    "",
    labels.why,
    `${labels.settings}: ${settingsUrl}`,
    `${labels.unsubscribe}: ${unsubscribeUrl}`,
  ].join("\n");

  return { subject: labels.subject, html, text };
}
