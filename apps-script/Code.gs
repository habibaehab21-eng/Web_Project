// Google Apps Script that sends Savora's confirmation emails from your Gmail over HTTPS,
// for hosts that block SMTP (Railway's free plan). Setup:
// 1. script.google.com > New project, paste this file, and put your MAIL_WEBHOOK_SECRET below.
// 2. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Approve the permissions.
// 3. Put the web app URL in MAIL_WEBHOOK_URL (in .env or the host's variables), with the same MAIL_WEBHOOK_SECRET.
const SECRET = 'PASTE_MAIL_WEBHOOK_SECRET_HERE';

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (SECRET.startsWith('PASTE_') || d.secret !== SECRET) return reply('error: wrong secret');
    MailApp.sendEmail({ to: d.to, subject: d.subject, htmlBody: d.html, name: d.name || 'Savora Restaurant' });
    return reply('ok');
  } catch (err) {
    return reply('error: ' + err.message);
  }
}

function reply(text) {
  return ContentService.createTextOutput(text);
}
