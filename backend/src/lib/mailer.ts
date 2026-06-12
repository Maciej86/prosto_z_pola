import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from './logger.js';

// Puste SMTP_USER → transport bez logowania (Mailpit lokalnie). Na prod: dane Mailguna.
const auth = env.mail.user ? { user: env.mail.user, pass: env.mail.pass } : undefined;

const transport = nodemailer.createTransport({
  host: env.mail.host,
  port: env.mail.port,
  secure: env.mail.secure,
  auth,
});

export interface SendMailParams {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Wysyła maila przez skonfigurowany transport. Rzuca błąd przy awarii SMTP. */
export const sendMail = async ({ to, subject, text, html }: SendMailParams): Promise<void> => {
  await transport.sendMail({ from: env.mail.from, to, subject, text, html });
  logger.info('Wysłano e-mail', { to, subject });
};
