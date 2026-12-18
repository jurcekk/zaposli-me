import { escapeHtml } from "./digest-template";

/** Email for tracker reminders that fall due today. */

export type ReminderItem = { title: string; company: string; status: string; notes: string | null };
export type ReminderLabels = { subject: string; greeting: string; intro: string; open: string; why: string; settings: string };

const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

export function renderReminderEmail({ items, labels, trackerUrl, settingsUrl }: { items: ReminderItem[]; labels: ReminderLabels; trackerUrl: string; settingsUrl: string }) {
  const e = escapeHtml;
  const rows = items
    .map(
      (item) => `<tr><td style="${FONT}padding:12px 0;border-top:1px solid #e2e8f0;">
  <div style="color:#0f172a;font-size:15px;font-weight:600;">${e(item.title)}</div>
  <div style="color:#475569;font-size:14px;">${e(item.company)} · ${e(item.status)}</div>
  ${item.notes ? `<div style="color:#334155;font-size:14px;margin-top:6px;white-space:pre-line;">${e(item.notes)}</div>` : ""}
</td></tr>`,
    )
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
  <a href="${e(trackerUrl)}" style="display:inline-block;background:#4f46e5;color:#ffffff;font-size:14px;font-weight:600;padding:10px 16px;border-radius:6px;text-decoration:none;">${e(labels.open)}</a>
</td></tr>
</table>
<p style="${FONT}color:#64748b;font-size:12px;line-height:1.5;max-width:600px;margin:16px auto 0;">
  ${e(labels.why)}<br><a href="${e(settingsUrl)}" style="color:#64748b;">${e(labels.settings)}</a>
</p>
</td></tr></table>
</body></html>`;
  const text = [
    labels.greeting,
    "",
    labels.intro,
    "",
    ...items.flatMap((item) => [`${item.title} · ${item.company} · ${item.status}`, ...(item.notes ? [item.notes] : []), ""]),
    `${labels.open}: ${trackerUrl}`,
    "",
    labels.why,
  ].join("\n");
  return { subject: labels.subject, html, text };
}
