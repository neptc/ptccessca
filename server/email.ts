import { readFile } from 'node:fs/promises';
import { Resend } from 'resend';
import type {
  EmailNotificationResult,
  ServiceSubmission,
  UserProfile,
} from '../src/types/portal.ts';

interface EmailDetail {
  label: string;
  value: string;
}

function formatPhilippineDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const formatted = new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  }).format(date);
  return `${formatted} PHT (UTC+8)`;
}

function formatPhilippineSchedule(date: string, time: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return `${date || 'Date not specified'} ${time} PHT (UTC+8)`.trim();
  }

  return formatPhilippineDateTime(`${date}T${time}:00+08:00`);
}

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
  details: EmailDetail[]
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
    const ptcLogo = await readFile(new URL('../src/images/ptc logo.png', import.meta.url));
    const safeHeading = escapeHtml(heading);
    const detailRows = details
      .map(
        ({ label, value }) =>
          `<tr><td style="padding:10px 12px;border-left:4px solid #0A3933;background:#f0f7f5"><div style="color:#42635e;font-size:12px;line-height:1.4;font-weight:700;text-transform:uppercase;letter-spacing:.04em">${escapeHtml(label)}</div><div style="padding-top:2px;color:#17211f;font-size:15px;line-height:1.5;font-weight:700;overflow-wrap:anywhere">${escapeHtml(value)}</div></td></tr><tr><td style="height:8px;font-size:0;line-height:0">&nbsp;</td></tr>`
      )
      .join('');
    const text = [
      heading,
      '',
      ...details.map((detail) => `${detail.label}: ${detail.value}`),
      '',
      'Pateros Technological College · CESSCA',
    ].join('\n');
    const result = await resend.emails.send({
      from,
      to,
      subject,
      text,
      attachments: [{
        filename: 'ptc-logo.png',
        content: ptcLogo,
        contentType: 'image/png',
        contentId: 'ptc-college-logo',
      }],
      html: `<div style="margin:0;padding:24px 12px;background:#f5f5f4;font-family:Arial,Helvetica,sans-serif;color:#17211f"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #d5e3df;border-radius:12px;overflow:hidden"><tr><td style="padding:16px 22px;background:#0A3933;color:#ffffff"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td valign="middle" style="width:44px;height:44px"><img src="cid:ptc-college-logo" width="44" height="44" alt="PTC logo" style="display:block;width:44px;height:44px;object-fit:contain"></td><td style="padding-left:12px;color:#ffffff;font-size:17px;line-height:1.35;font-weight:700;letter-spacing:.04em">PATEROS TECHNOLOGICAL COLLEGE</td></tr></table></td></tr><tr><td style="padding:22px 24px 8px"><h1 style="margin:0;color:#0A3933;font-size:21px;line-height:1.35;font-weight:700">${safeHeading}</h1></td></tr><tr><td style="padding:12px 24px 22px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${detailRows}</table><p style="margin:12px 0 0;padding-top:14px;border-top:1px solid #d5e3df;color:#42635e;font-size:13px;line-height:1.5;font-weight:700">Pateros Technological College · CESSCA</p></td></tr></table></td></tr></table></div>`,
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

export function sendStudentRegistrationConfirmation(
  student: Pick<UserProfile, 'fullName' | 'email' | 'studentOrEmployeeId' | 'section' | 'createdAt'>
): Promise<EmailNotificationResult> {
  return sendEmail(
    student.email,
    'Your PTC CESSCA student account is ready',
    'Your student account is registered',
    [
      { label: 'Student', value: student.fullName },
      { label: 'Institutional Gmail', value: student.email },
      { label: 'Student ID', value: student.studentOrEmployeeId },
      { label: 'Section', value: student.section },
      { label: 'Registered At', value: formatPhilippineDateTime(student.createdAt) },
      { label: 'Next Step', value: 'Sign in to access PTC CESSCA services and submit applications.' },
    ]
  );
}

export function sendPasswordResetCode(
  email: string,
  code: string
): Promise<EmailNotificationResult> {
  return sendEmail(
    email,
    'Your PTC CESSCA password reset code',
    'Reset your PTC CESSCA password',
    [
      { label: 'Verification Code', value: code },
      { label: 'Expires In', value: '10 minutes' },
      { label: 'Security Notice', value: 'If you did not request this code, you can ignore this email.' },
    ]
  );
}

export function sendRequestConfirmation(
  appointment: ServiceSubmission
): Promise<EmailNotificationResult> {
  return sendEmail(
    appointment.applicantEmail,
    `Request received: ${appointment.referenceCode}`,
    'We received your request',
    [
      { label: 'Request Status', value: appointment.status },
      { label: 'Reference No.', value: appointment.referenceCode },
      { label: 'Submitted At', value: formatPhilippineDateTime(appointment.createdAt) },
      { label: 'Service', value: appointment.serviceName },
      { label: 'Department', value: appointment.department },
      { label: 'Section', value: appointment.applicantSection },
      {
        label: 'Preferred Schedule',
        value: formatPhilippineSchedule(appointment.preferredDate, appointment.preferredTime),
      },
      ...(appointment.submittedByName
        ? [{ label: 'Submitted By', value: appointment.submittedByName }]
        : []),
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
      { label: 'Request Status', value: appointment.status },
      { label: 'Reference No.', value: appointment.referenceCode },
      { label: 'Submitted At', value: formatPhilippineDateTime(appointment.createdAt) },
      { label: 'Applicant', value: appointment.applicantName },
      { label: 'Applicant Email', value: appointment.applicantEmail },
      { label: 'Student ID', value: appointment.studentId },
      { label: 'Section', value: appointment.applicantSection },
      { label: 'Service', value: appointment.serviceName },
      { label: 'Department', value: appointment.department },
      {
        label: 'Preferred Schedule',
        value: formatPhilippineSchedule(appointment.preferredDate, appointment.preferredTime),
      },
      ...(appointment.submittedByName
        ? [{ label: 'Submitted By Admin', value: appointment.submittedByName }]
        : []),
    ]
  );
}

export function sendRequestStatusUpdate(
  appointment: ServiceSubmission
): Promise<EmailNotificationResult> {
  const details = [
    { label: 'Request Status', value: appointment.status },
    { label: 'Reference No.', value: appointment.referenceCode },
    { label: 'Updated At', value: formatPhilippineDateTime(new Date().toISOString()) },
    { label: 'Service', value: appointment.serviceName },
  ];
  if (appointment.preferredDate || appointment.preferredTime) {
    details.push(
      {
        label: 'Schedule',
        value: formatPhilippineSchedule(appointment.preferredDate, appointment.preferredTime),
      }
    );
  }
  if (appointment.adminNotes) {
    details.push({ label: 'Office Remarks', value: appointment.adminNotes });
  }

  return sendEmail(
    appointment.applicantEmail,
    `Request status update: ${appointment.referenceCode}`,
    'Your request status was updated',
    details
  );
}
