// Server only. Never serialize credentials in an offer or API response.
export function receiptTransport() {
  const env = (key: string) => process.env[key]?.trim() || "";
  const gmail = env("GMAIL_USER");
  const gmailPass = env("GMAIL_APP_PASSWORD");
  const from = env("GMAIL_FROM") || gmail;
  const valid = (value: string) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);
  if (valid(gmail) && valid(from) && gmailPass) {
    return { kind: "smtp" as const, from, options: {
      service: "gmail", auth: { user: gmail, pass: gmailPass },
    } };
  }
  const host = env("SMTP_HOST");
  const port = Number(env("SMTP_PORT") || "587");
  const user = env("SMTP_USER");
  const pass = env("SMTP_PASS");
  const sender = env("SMTP_FROM") || user;
  if (host && Number.isInteger(port) && port > 0 && port <= 65535 && user && pass && valid(sender)) {
    return { kind: "smtp" as const, from: sender, options: {
      host, port, secure: port === 465, requireTLS: true, auth: { user, pass },
    } };
  }
  const url = env("EMAIL_WEBHOOK_URL");
  const secret = env("EMAIL_WEBHOOK_SECRET");
  if (secret && URL.canParse(url) && new URL(url).protocol === "https:") {
    return { kind: "webhook" as const, url, secret,
      from: env("GTC_SUPPORT_EMAIL") || undefined };
  }
  return null;
}
