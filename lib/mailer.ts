import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

let cachedTransporter: Transporter | null = null;

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  const port = Number(process.env.SMTP_PORT ?? 465);
  cachedTransporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    // 465 — неявный SSL/TLS сразу; 587/25 — STARTTLS (secure: false, но requireTLS).
    secure: port === 465,
    requireTLS: port !== 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  return cachedTransporter;
}

export async function sendMail(options: { to: string; subject: string; html: string }) {
  const senderEmail = process.env.SMTP_SENDER_EMAIL;
  const senderName = process.env.SMTP_SENDER_NAME || "Santa's Secret Office";

  if (!process.env.SMTP_HOST || !senderEmail) {
    throw new Error("SMTP не настроен: заполните SMTP_HOST/SMTP_SENDER_EMAIL в .env.local");
  }

  await getTransporter().sendMail({
    from: `"${senderName}" <${senderEmail}>`,
    to: options.to,
    subject: options.subject,
    html: options.html,
  });
}
