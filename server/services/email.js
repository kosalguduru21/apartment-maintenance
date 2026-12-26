import nodemailer from 'nodemailer';

let transport;

export function sendEmail(to, subject, text) {
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return transport.sendMail({
    from: 'Apartment Maintenance <no-reply@example.com>',
    to,
    subject,
    text,
  });
}
