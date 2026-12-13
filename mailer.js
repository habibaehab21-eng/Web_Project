// Sends confirmation emails. Settings come from the .env file (see .env.example).
// Without settings the site still works: emails are just printed in the terminal.
const nodemailer = require('nodemailer');

const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, MAIL_WEBHOOK_URL, MAIL_WEBHOOK_SECRET } = process.env;

// MAIL_FROM may be a full "Name <address>" (needed for Brevo, whose login is not an address you can send from)
// or just a display name, in which case the login address is used.
const FROM = MAIL_FROM?.includes('<') ? MAIL_FROM : `"${MAIL_FROM || 'Savora Restaurant'}" <${SMTP_USER}>`;

// Hosts like Railway's free plan block SMTP, so a Google Apps Script web app (apps-script/Code.gs)
// can send the mail over HTTPS instead. When its URL and secret are set, it is used instead of SMTP.
async function sendViaWebhook(mail) {
    const res = await fetch(MAIL_WEBHOOK_URL, {
        method: 'POST',
        body: JSON.stringify({ secret: MAIL_WEBHOOK_SECRET, to: mail.to, subject: mail.subject, html: mail.html,
            name: FROM.replace(/\s*<.*>/, '').replace(/"/g, '') }),
    });
    const text = (await res.text()).trim();
    if (text !== 'ok') throw new Error(`Apps Script answered: ${text.slice(0, 200)}`);
}

const useWebhook = Boolean(MAIL_WEBHOOK_URL && MAIL_WEBHOOK_SECRET);
const enabled = useWebhook || Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);

const transporter = useWebhook ? { sendMail: sendViaWebhook } : enabled && nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 465,
    secure: (Number(SMTP_PORT) || 465) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
});

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function reservationHtml(r) {
    const row = (k, v) => `<tr><td style="padding:8px 0;color:#888">${k}</td><td style="padding:8px 0;text-align:right;font-weight:600;color:#1B1B1B">${v}</td></tr>`;
    return `
    <div style="background:#FAF6F1;padding:30px 15px;font-family:Arial,sans-serif">
      <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden">
        <div style="background:#1B1B1B;padding:25px;text-align:center">
          <h1 style="margin:0;color:#C8956C;font-family:Georgia,serif;letter-spacing:3px">Savora</h1>
        </div>
        <div style="padding:30px">
          <h2 style="margin:0 0 10px;color:#1B1B1B">Your table is booked!</h2>
          <p style="color:#555">Hi ${esc(r.full_name)}, thank you for choosing Savora. Here are your booking details:</p>
          <p style="text-align:center;font-size:22px;letter-spacing:3px;color:#C8956C;border:2px dashed #C8956C;border-radius:10px;padding:10px">${esc(r.code)}</p>
          <table style="width:100%;border-collapse:collapse;font-size:15px">
            ${row('Branch', esc(r.branch))}
            ${row('Date', esc(r.res_date))}
            ${row('Time', esc(r.res_time))}
            ${row('Guests', r.guests)}
            ${row('Deposit', `${r.deposit} EGP`)}
            ${row('Payment', esc(r.payment_method.toUpperCase()) + (r.payment_ref ? ` · ${esc(r.payment_ref)}` : ''))}
            ${r.special_requests ? row('Requests', esc(r.special_requests)) : ''}
          </table>
          ${r.payment_method === 'fawry' ? '<p style="color:#555;font-size:14px">Please pay your Fawry reference at any Fawry outlet within 24 hours to keep your booking.</p>' : ''}
          <p style="color:#555;font-size:14px">The remaining amount is paid at the restaurant. See you soon!</p>
        </div>
        <div style="background:#111;color:#888;text-align:center;padding:15px;font-size:12px">Savora Restaurant · 123 Food Street, Cairo · +20 123 456 7890</div>
      </div>
    </div>`;
}

// Fire-and-forget: a mail problem must never break the booking itself.
function sendReservationConfirmation(r) {
    const mail = {
        from: FROM,
        to: r.email,
        subject: `Your Savora reservation ${r.code} is confirmed`,
        html: reservationHtml(r),
    };
    if (!enabled) {
        console.log(`[email not configured] Would send "${mail.subject}" to ${r.email}`);
        return;
    }
    transporter.sendMail(mail)
        .then(() => console.log(`Confirmation email sent to ${r.email}`))
        .catch((e) => console.error(`Could not send email to ${r.email}: ${e.message}`));
}

// A Contact-form message is forwarded to the restaurant's own inbox (the sender address).
function sendContactNotification(m) {
    const mail = {
        from: FROM,
        to: FROM.match(/<(.+)>/)?.[1],
        subject: `New message from ${m.name} (Savora website)`,
        html: `<div style="font-family:Arial,sans-serif;color:#1B1B1B">
          <h2 style="color:#C8956C">New message from the website</h2>
          <p><b>Name:</b> ${esc(m.name)}<br><b>Email:</b> <a href="mailto:${esc(m.email)}">${esc(m.email)}</a></p>
          <p style="white-space:pre-wrap;background:#FAF6F1;padding:15px;border-radius:10px">${esc(m.message)}</p>
          <p style="color:#888;font-size:13px">Reply to the email above to answer. The message is also in the Admin Dashboard.</p></div>`,
    };
    if (!enabled) {
        console.log(`[email not configured] Would forward the message from ${m.email}`);
        return;
    }
    transporter.sendMail(mail)
        .then(() => console.log(`Contact message from ${m.email} forwarded`))
        .catch((e) => console.error(`Could not forward contact message: ${e.message}`));
}

module.exports = { enabled, transporter, FROM, sendReservationConfirmation, sendContactNotification, reservationHtml };
