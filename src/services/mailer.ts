/**
 * Transactional email. Uses Resend's HTTP API when RESEND_API_KEY and MAIL_FROM are
 * configured; otherwise reports that email isn't set up so the UI can fall back to a
 * copyable message / mailto link.
 */
export function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

export interface MailInput {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
  fromName?: string;
  attachments?: { filename: string; content: Buffer }[];
}

export async function sendMail(input: MailInput): Promise<{ sent: boolean; id?: string; reason?: string }> {
  if (!isEmailConfigured()) return { sent: false, reason: "not_configured" };

  const fromAddress = process.env.MAIL_FROM as string;
  const from = input.fromName && !fromAddress.includes("<")
    ? `${input.fromName.replace(/[<>"]/g, "")} <${fromAddress}>`
    : fromAddress;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      reply_to: input.replyTo || undefined,
      attachments: input.attachments?.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })),
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("Email send failed", res.status, detail);
    return { sent: false, reason: `provider_error_${res.status}` };
  }
  const json = (await res.json().catch(() => ({}))) as { id?: string };
  return { sent: true, id: json.id };
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface BrandedEmail {
  brand: { name: string; logoUrl?: string; primaryColor: string; accentColor: string; website?: string; email?: string };
  baseUrl: string;
  heading: string;
  greeting: string;
  paragraphs: string[];
  facts?: [string, string][];
  primaryAction?: { label: string; href: string };
  secondaryAction?: { label: string; href: string };
  footnote?: string;
}

/** Tenant-branded, email-client-safe HTML (tables + inline styles). */
export function brandedEmailHtml(e: BrandedEmail): string {
  const { brand } = e;
  const logo = brand.logoUrl
    ? `<img src="${escapeHtml(brand.logoUrl.startsWith("/") ? e.baseUrl + brand.logoUrl : brand.logoUrl)}" alt="${escapeHtml(brand.name)}" height="40" style="display:block;margin:0 auto 12px;max-height:40px;border:0" />`
    : "";
  const facts = (e.facts || [])
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 0;color:#64748b;width:150px;font-size:13px">${escapeHtml(k)}</td><td style="padding:6px 0;color:#0f172a;font-weight:600;font-size:13px">${escapeHtml(v)}</td></tr>`
    )
    .join("");
  const button = (a: { label: string; href: string }, primary: boolean) =>
    `<a href="${escapeHtml(a.href)}" style="display:inline-block;margin:4px;padding:12px 24px;border-radius:999px;font-weight:600;font-size:14px;text-decoration:none;${
      primary
        ? `background:${brand.primaryColor};color:#ffffff`
        : "background:#f1f5f9;color:#0f172a;border:1px solid #e2e8f0"
    }">${escapeHtml(a.label)}</a>`;

  return `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#f5f7fb">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td style="height:6px;background:linear-gradient(90deg,${brand.primaryColor},${brand.accentColor});background-color:${brand.primaryColor}"></td></tr>
<tr><td style="padding:28px 28px 8px;text-align:center">${logo}<div style="font-size:13px;font-weight:600;color:${brand.primaryColor};letter-spacing:.02em">${escapeHtml(brand.name)}</div>
<h1 style="margin:10px 0 0;font-size:22px;line-height:1.3;color:#0f172a">${escapeHtml(e.heading)}</h1></td></tr>
<tr><td style="padding:16px 28px 8px;color:#334155;font-size:15px;line-height:1.6">
<p style="margin:0 0 12px">${escapeHtml(e.greeting)}</p>
${e.paragraphs.map((p) => `<p style="margin:0 0 12px">${escapeHtml(p)}</p>`).join("")}
${facts ? `<table role="presentation" width="100%" style="margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 16px">${facts}</table>` : ""}
</td></tr>
${e.primaryAction || e.secondaryAction ? `<tr><td style="padding:8px 28px 24px;text-align:center">${e.primaryAction ? button(e.primaryAction, true) : ""}${e.secondaryAction ? button(e.secondaryAction, false) : ""}</td></tr>` : ""}
${e.footnote ? `<tr><td style="padding:0 28px 24px;color:#64748b;font-size:12px;line-height:1.5">${escapeHtml(e.footnote)}</td></tr>` : ""}
<tr><td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;text-align:center;color:#94a3b8;font-size:11px">${escapeHtml(brand.name)}${brand.website ? ` · ${escapeHtml(brand.website)}` : ""} · Verified by Onqeva</td></tr>
</table></body></html>`;
}
