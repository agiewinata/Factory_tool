// A tiny email server for the tests: the app sends its emails here (SMTP_URL=smtp://127.0.0.1:5299) and the test reads the link.
import { createServer } from 'node:net';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Emails arrive with long lines folded ("quoted-printable"): undo that. */
const unfold = (raw) => (/quoted-printable/i.test(raw)
  ? raw.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  : raw);

export async function openMailbox(port = Number(new URL(process.env.SMTP_URL || 'smtp://127.0.0.1:5299').port)) {
  const mails = [];
  const server = createServer((socket) => {
    let text = '', to = '', inMail = false;
    const say = (line) => socket.write(line + '\r\n');
    socket.on('error', () => {});
    socket.on('data', (chunk) => {
      text += chunk;
      for (;;) {
        const end = inMail ? text.indexOf('\r\n.\r\n') : text.indexOf('\r\n');
        if (end < 0) return;
        const part = text.slice(0, end);
        text = text.slice(end + (inMail ? 5 : 2));
        if (inMail) { mails.push({ to, text: unfold(part) }); inMail = false; say('250 ok'); continue; }
        const word = part.slice(0, 4).toUpperCase();
        if (word === 'RCPT') to = part.match(/<(.+)>/)[1].toLowerCase();
        if (word === 'DATA') { inMail = true; say('354 go'); } else if (word === 'QUIT') { say('221 bye'); socket.end(); } else say('250 ok');
      }
    });
    say('220 test');
  });
  // Test files run side by side; the next one waits until this one is done with the port.
  for (let tries = 0; ; tries++) {
    const open = await new Promise((done) => { server.once('error', () => done(false)); server.listen(port, '127.0.0.1', () => done(true)); });
    if (open) break;
    if (tries > 400) throw new Error(`Port ${port} stays busy`);
    await wait(200);
  }
  return {
    count: (to) => mails.filter((m) => m.to === to).length,
    /** The newest email to this address with "part" in its link (waits up to 5 seconds), and removes it. */
    async link(to, part = '') {
      for (let i = 0; i < 100; i++) {
        const at = mails.findLastIndex((m) => m.to === to);
        const link = at < 0 ? undefined : mails[at].text.match(/https?:\/\/\S+/)?.[0];
        if (link?.includes(part)) { mails.splice(at, 1); return link; }
        await wait(50);
      }
      throw new Error(`No email with a link came for ${to}`);
    },
    close: () => new Promise((done) => { server.close(done); server.closeAllConnections?.(); }),
  };
}
