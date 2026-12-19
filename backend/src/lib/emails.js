/** Transactional email templates. All user-supplied values are HTML-escaped. */
import config from '../config.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const formatWhen = (d) =>
  new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' });

function layout(title, bodyHtml, cta) {
  const button = cta
    ? `<p style="margin:28px 0"><a href="${esc(cta.url)}" style="background:#047857;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600;display:inline-block">${esc(cta.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Segoe UI,Arial,sans-serif;color:#0f172a">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
  <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden">
    <tr><td style="background:#064e3b;padding:20px 28px;color:#ecfdf5;font-size:20px;font-weight:700">NestQuest</td></tr>
    <tr><td style="padding:28px">
      <h1 style="font-size:20px;margin:0 0 16px">${esc(title)}</h1>
      ${bodyHtml}${button}
      <p style="color:#64748b;font-size:12px;margin-top:32px">You received this email because of activity on your NestQuest account or a viewing request made with this address.</p>
    </td></tr></table></td></tr></table></body></html>`;
}

export function resetPasswordEmail(user, link) {
  return {
    to: user.email,
    subject: 'Reset your NestQuest password',
    text: `Hi ${user.name},\n\nWe received a request to reset your password. Open this link within ${config.resetTokenTtlMinutes} minutes:\n${link}\n\nIf you didn't ask for this, you can ignore this email; your password stays the same.`,
    html: layout(
      'Reset your password',
      `<p>Hi ${esc(user.name)},</p><p>We received a request to reset your password. The link below works once and expires in ${config.resetTokenTtlMinutes} minutes.</p>
       <p style="color:#64748b">If you didn't ask for this, ignore this email; your password stays the same.</p>`,
      { url: link, label: 'Choose a new password' },
    ),
  };
}

export function bookingReceivedEmail(appt, property, cancelLink) {
  const when = formatWhen(appt.scheduledAt);
  return {
    to: appt.email,
    subject: `Viewing requested: ${property.title}`,
    text: `Hi ${appt.name},\n\nYour viewing request for "${property.title}" (${property.location.locality}, ${property.location.city}) on ${when} has been sent to the owner. We'll email you when they confirm.\n\n${cancelLink ? `Need to cancel? ${cancelLink}\n` : ''}`,
    html: layout(
      'Viewing request sent',
      `<p>Hi ${esc(appt.name)},</p><p>Your request to view <strong>${esc(property.title)}</strong> in ${esc(property.location.locality)}, ${esc(property.location.city)} on <strong>${esc(when)}</strong> has been sent to the owner. We'll email you as soon as they confirm.</p>`,
      cancelLink ? { url: cancelLink, label: 'Cancel this viewing' } : { url: `${config.siteUrl}/dashboard`, label: 'View in dashboard' },
    ),
  };
}

export function ownerNewRequestEmail(owner, appt, property) {
  const when = formatWhen(appt.scheduledAt);
  return {
    to: owner.email,
    subject: `New viewing request for ${property.title}`,
    text: `Hi ${owner.name},\n\n${appt.name} (${appt.email}${appt.phone ? `, ${appt.phone}` : ''}) wants to view "${property.title}" on ${when}.\n${appt.message ? `Message: ${appt.message}\n` : ''}\nConfirm or decline it from your dashboard: ${config.siteUrl}/dashboard`,
    html: layout(
      'New viewing request',
      `<p>Hi ${esc(owner.name)},</p><p><strong>${esc(appt.name)}</strong> (${esc(appt.email)}${appt.phone ? `, ${esc(appt.phone)}` : ''}) wants to view <strong>${esc(property.title)}</strong> on <strong>${esc(when)}</strong>.</p>
       ${appt.message ? `<blockquote style="border-left:3px solid #10b981;margin:0;padding:8px 14px;color:#334155">${esc(appt.message)}</blockquote>` : ''}`,
      { url: `${config.siteUrl}/dashboard?tab=requests`, label: 'Review request' },
    ),
  };
}

export function statusChangedEmail(appt, property, status) {
  const when = formatWhen(appt.scheduledAt);
  const word = status === 'confirmed' ? 'confirmed' : 'cancelled';
  return {
    to: appt.email,
    subject: `Viewing ${word}: ${property.title}`,
    text: `Hi ${appt.name},\n\nYour viewing of "${property.title}" on ${when} has been ${word}.`,
    html: layout(
      `Viewing ${word}`,
      `<p>Hi ${esc(appt.name)},</p><p>Your viewing of <strong>${esc(property.title)}</strong> on <strong>${esc(when)}</strong> has been <strong>${word}</strong>.</p>`,
      { url: `${config.siteUrl}/properties/${property.slug || property._id}`, label: 'View property' },
    ),
  };
}

/** To the owner, when the visitor cancels (written for the owner, not a copy of the visitor's email). */
export function ownerCancelledEmail(owner, appt, property) {
  const when = formatWhen(appt.scheduledAt);
  return {
    to: owner.email,
    subject: `Viewing cancelled by ${appt.name}: ${property.title}`,
    text: `Hi ${owner.name},\n\n${appt.name} has cancelled their viewing of "${property.title}" on ${when}. The slot is free again.\n\nYour dashboard: ${config.siteUrl}/dashboard?tab=requests`,
    html: layout(
      'A viewing was cancelled',
      `<p>Hi ${esc(owner.name)},</p><p><strong>${esc(appt.name)}</strong> has cancelled their viewing of <strong>${esc(property.title)}</strong> on <strong>${esc(when)}</strong>. The slot is free again.</p>`,
      { url: `${config.siteUrl}/dashboard?tab=requests`, label: 'Open dashboard' },
    ),
  };
}
