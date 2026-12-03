import { Resend } from 'resend';
import type { EmailNotificationResult, ServiceSubmission } from '../src/types/portal.ts';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character]!;
  });
}

async function sendEmail(
  to: string,
  subject: string,
  heading: string,
  details: string[]
): Promise<EmailNotificationResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !from) {
    return {
      sent: false,
      message: 'Request saved, but email is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL.',
    };
  }

  try {
    const resend = new Resend(apiKey);
    const safeHeading = escapeHtml(heading);
    const detailRows = details
      .map(
        (detail) =>
          `<tr><td style="padding:7px 0;color:#17211f;font-size:15px;line-height:1.5"><strong>${escapeHtml(detail)}</strong></td></tr>`
      )
      .join('');
    const text = [
      heading,
      '',
      ...details.map((detail) => `- ${detail}`),
      '',
      'Pateros Technological College · CESSCA',
    ].join('\n');
    const result = await resend.emails.send({
      from,
      to,
      subject,
      text,
      html: `<div style="margin:0;padding:24px 12px;background:#f5f5f4;font-family:Arial,Helvetica,sans-serif;color:#17211f"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #e7e5e4;border-radius:12px;overflow:hidden"><tr><td style="padding:22px 24px;background:#0A3933;color:#ffffff"><h1 style="margin:0;font-size:21px;line-height:1.35;font-weight:700;color:#ffffff"><strong>${safeHeading}</strong></h1></td></tr><tr><td style="padding:20px 24px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${detailRows}</table><p style="margin:20px 0 0;padding-top:14px;border-top:1px solid #e7e5e4;color:#57534e;font-size:13px;line-height:1.5"><strong>Pateros Technological College · CESSCA</strong></p></td></tr></table></td></tr></table></div>`,
    });
    if (result.error) {
      console.error('Resend email delivery failed:', result.error.message);
      return {
        sent: false,
        message: 'Request saved, but the notification email could not be sent. Check the Resend sender configuration.',
      };
    }
    return {
      sent: true,
      message: 'Resend accepted the email for delivery. Inbox placement depends on the recipient mail provider.',
    };
  } catch (error) {
    console.error('Resend email delivery failed:', error);
    return {
      sent: false,
      message: 'Request saved, but the notification email could not be sent. Check the server logs and Resend configuration.',
    };
  }
}

export function sendRequestConfirmation(
  appointment: ServiceSubmission
): Promise<EmailNotificationResult> {
  return sendEmail(
    appointment.applicantEmail,
    `Request received: ${appointment.referenceCode}`,
    'We received your request',
    [
      `Reference: ${appointment.referenceCode}`,
      `Service: ${appointment.serviceName}`,
      `Department: ${appointment.department}`,
      `Preferred schedule: ${appointment.preferredDate || 'Not specified'} ${appointment.preferredTime}`,
      `Status: ${appointment.status}`,
    ]
  );
}

export function sendNewRequestNotification(
  appointment: ServiceSubmission,
  cesscaEmail: string
): Promise<EmailNotificationResult> {
  return sendEmail(
    cesscaEmail,
    `New application received: ${appointment.referenceCode}`,
    'A new service request was submitted',
    [
      `Reference: ${appointment.referenceCode}`,
      `Applicant: ${appointment.applicantName}`,
      `Applicant email: ${appointment.applicantEmail}`,
      `Service: ${appointment.serviceName}`,
      `Department: ${appointment.department}`,
      `Preferred schedule: ${appointment.preferredDate || 'Not specified'} ${appointment.preferredTime}`,
    ]
  );
}

export function sendRequestStatusUpdate(
  appointment: ServiceSubmission
): Promise<EmailNotificationResult> {
  const details = [
    `Reference: ${appointment.referenceCode}`,
    `Service: ${appointment.serviceName}`,
    `New status: ${appointment.status}`,
  ];
  if (appointment.preferredDate || appointment.preferredTime) {
    details.push(
      `Schedule: ${appointment.preferredDate || 'Date not specified'} ${appointment.preferredTime}`
    );
  }
  if (appointment.adminNotes) details.push(`Office remarks: ${appointment.adminNotes}`);

  return sendEmail(
    appointment.applicantEmail,
    `Request status update: ${appointment.referenceCode}`,
    'Your request status was updated',
    details
  );
}
