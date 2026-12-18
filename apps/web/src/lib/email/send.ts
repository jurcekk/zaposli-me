import "server-only";

/**
 * Sends email through Resend's HTTP API when RESEND_API_KEY is set (production), otherwise to the local
 * Supabase Mailpit (MAILPIT_URL, development). With neither, nothing is sent.
 */

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
};

function sender(): { name: string; email: string } {
  const from = process.env.EMAIL_FROM || "rezime <pregled@rezime.local>";
  const match = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return match ? { name: match[1], email: match[2] } : { name: "", email: from.trim() };
}

export async function sendEmail(email: OutgoingEmail): Promise<"sent" | "skipped"> {
  const from = sender();
  if (process.env.RESEND_API_KEY) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: from.name ? `${from.name} <${from.email}>` : from.email,
        to: [email.to],
        subject: email.subject,
        html: email.html,
        text: email.text,
        headers: email.headers,
      }),
    });
    if (!response.ok) throw new Error(`Resend failed (${response.status}): ${await response.text()}`);
    return "sent";
  }
  if (process.env.MAILPIT_URL) {
    const response = await fetch(`${process.env.MAILPIT_URL.replace(/\/$/, "")}/api/v1/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        From: { Email: from.email, Name: from.name },
        To: [{ Email: email.to }],
        Subject: email.subject,
        HTML: email.html,
        Text: email.text,
        Headers: email.headers,
      }),
    });
    if (!response.ok) throw new Error(`Mailpit failed (${response.status}): ${await response.text()}`);
    return "sent";
  }
  console.warn(`No email transport configured (RESEND_API_KEY or MAILPIT_URL); not sent: ${email.subject}`);
  return "skipped";
}
