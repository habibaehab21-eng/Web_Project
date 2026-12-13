// Sends a sample booking email to check the .env settings:  npm run test-email [to@address]
try { process.loadEnvFile(); } catch { console.error('No .env file found. Copy .env.example to .env and fill it in.'); process.exit(1); }
const { enabled, transporter, FROM, reservationHtml } = require('./mailer');
if (!enabled) { console.error('Fill SMTP_HOST, SMTP_USER and SMTP_PASS (or MAIL_WEBHOOK_URL and MAIL_WEBHOOK_SECRET) in .env.'); process.exit(1); }
const to = process.argv[2] || FROM.match(/<(.+)>/)?.[1];
transporter.sendMail({
    from: FROM, to, subject: 'Savora test email',
    html: reservationHtml({ full_name: 'Test Guest', code: 'RSV-TEST01', branch: 'Downtown Cairo', res_date: '2026-12-20',
        res_time: '8:00 PM', guests: 2, deposit: 1000, payment_method: 'visa' }),
})
    .then(() => console.log(`Test email sent from ${FROM} to ${to}. Check the inbox (and Spam).`))
    .catch((e) => {
        console.error('Sending failed:', e.message);
        if (/Invalid login|535|auth/i.test(e.message)) console.error('The login was refused: check SMTP_USER and SMTP_PASS in .env.');
        if (/sender|not.*valid|unauthori[sz]ed/i.test(e.message)) console.error('The sender address in MAIL_FROM must be the email you signed up to Brevo with.');
        process.exit(1);
    });
