/**
 * mailer.js — Gmail emails for L'apprenti UPM (via Nodemailer): the day-before event reminders.
 *
 * Sign-in codes are NOT sent from here any more — Supabase Auth emails them (set the same
 * Gmail as "Custom SMTP" in the Supabase dashboard, see README).
 *
 * Set GMAIL_USER + GMAIL_APP_PASSWORD (a Gmail "App Password", not your normal password).
 * Without them, reminders are simply not sent.
 */
const nodemailer = require('nodemailer');

let transporter = null;

function mailEnabled() {
  return !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

function getTransporter() {
  if (!mailEnabled()) throw new Error('Mailer disabled');
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD }
    });
  }
  return transporter;
}

/* customer-typed text goes into the HTML email, so escape it */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* event-day reminder, sent ~1 day before (see reminders.js) */
async function sendReminderEmail({ to, booking, eventLabel, when }) {
  const tx = getTransporter();
  const rows = [
    ['Event', eventLabel], ['Date & time', when],
    ['Guests', `${booking.guests} pax`], ['Reference', booking.ref],
    ['Venue', booking.venue || 'L\'apprenti UPM, Serdang, Selangor'],
  ];
  await tx.sendMail({
    from: `"L'apprenti UPM" <${process.env.GMAIL_USER}>`,
    to,
    subject: `Reminder: ${eventLabel} is tomorrow`,
    text: `This is a reminder that your event "${eventLabel}" at L'apprenti UPM is on ${when}.\n` +
      rows.slice(2).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\nWe look forward to hosting you!',
    html: `<div style="font-family:Arial,sans-serif;max-width:420px;margin:0 auto">
      <h2 style="color:#16291e">L'apprenti UPM</h2>
      <p>This is a friendly reminder that your event is <b>tomorrow</b>:</p>
      <table style="border-collapse:collapse;width:100%;margin:12px 0">
        ${rows.map(([k, v]) => `<tr><td style="padding:6px 0;color:#666">${k}</td><td style="padding:6px 0;font-weight:bold;color:#16291e">${esc(v)}</td></tr>`).join('')}
      </table>
      <p style="color:#666">We look forward to hosting you! Contact us at +60 13-585 8669 if anything changes.</p>
    </div>`
  });
}

module.exports = { mailEnabled, sendReminderEmail };
