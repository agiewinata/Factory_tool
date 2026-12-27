// The two emails the app sends: "confirm your email" and "new password". Plain text, Indonesian first, then English.
import { createTransport } from 'nodemailer';
import { tooMany } from './limits';

const TEXTS = {
  confirm: {
    subject: 'Giling: konfirmasi email / confirm your email',
    id: 'Buka tautan ini untuk mengonfirmasi email Anda, lalu masuk dengan kata sandi Anda:',
    en: 'Open this link to confirm your email, then sign in with your password:',
    idNot: 'Tidak merasa mendaftar di Giling? Jangan buka tautannya dan abaikan email ini.',
    enNot: 'Did not sign up for Giling? Do not open the link and ignore this email.',
  },
  reset: {
    subject: 'Giling: kata sandi baru / new password',
    id: 'Buka tautan ini untuk membuat kata sandi baru (berlaku 1 jam):',
    en: 'Open this link to choose a new password (works for 1 hour):',
    idNot: 'Tidak meminta ini? Abaikan email ini; kata sandi Anda tidak berubah.',
    enNot: 'Did not ask for this? Ignore this email; your password stays the same.',
  },
};
export type MailKind = keyof typeof TEXTS;

const online = process.env.NODE_ENV === 'production';
/** Can this server send email? On a laptop it always "can": without a sender the link is shown in the terminal. */
export const canMail = () => Boolean(process.env.SMTP_URL) || !online;

/** Sends one email with its link. At most 5 to one address in 10 minutes, so nobody's inbox can be flooded through the app. */
export async function sendMail(to: string, kind: MailKind, link: string): Promise<void> {
  if (await tooMany(`mail|${to}`, 5, 600)) return;
  const text = TEXTS[kind];
  if (!process.env.SMTP_URL) {
    if (online) throw new Error('SMTP_URL is missing: the app cannot send email');
    console.log(`\n[email to ${to}] ${text.subject}\n${link}\n`);
    return;
  }
  const { SMTP_URL, MAIL_FROM = 'Giling <no-reply@localhost>' } = process.env;
  await createTransport(SMTP_URL).sendMail({
    from: MAIL_FROM, to: { name: '', address: to }, subject: text.subject,
    text: `${text.id}\n${link}\n\n${text.idNot}\n\n---\n\n${text.en}\n${link}\n\n${text.enNot}\n`,
  });
}
