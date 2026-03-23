import { Resend } from 'resend';
import { config } from './env';
import { dev } from '$app/environment';

const resend = config.email.resendApiKey ? new Resend(config.email.resendApiKey) : null;

interface SendEmailOptions {
	to: string;
	subject: string;
	html: string;
	text?: string;
}

export async function sendEmail(options: SendEmailOptions): Promise<{ success: boolean; error?: string }> {
	if (dev) {
		console.log('='.repeat(50));
		console.log('EMAIL' + (resend ? ' (sending via Resend)' : ' (dev mode - not sent)'));
		console.log('='.repeat(50));
		console.log('To:', options.to);
		console.log('Subject:', options.subject);
		console.log('Text:', options.text || '(HTML only)');
		console.log('='.repeat(50));
	}

	if (!resend) {
		if (dev) {
			return { success: true };
		}
		console.error('Resend API key not configured');
		return { success: false, error: 'Email service not configured' };
	}

	try {
		const { error } = await resend.emails.send({
			from: `${config.email.fromName} <${config.email.fromAddress}>`,
			to: options.to,
			subject: options.subject,
			html: options.html,
			text: options.text
		});

		if (error) {
			console.error('Failed to send email:', error);
			return dev ? { success: true } : { success: false, error: error.message };
		}

		return { success: true };
	} catch (e) {
		console.error('Email sending error:', e);
		return dev ? { success: true } : { success: false, error: 'Failed to send email' };
	}
}

export async function sendVerificationEmail(email: string, code: string): Promise<{ success: boolean; error?: string }> {
	if (dev) {
		console.log('');
		console.log('*'.repeat(50));
		console.log('* VERIFICATION CODE:', code);
		console.log('*'.repeat(50));
		console.log('');
	}

	const subject = 'Verify your pumps.gg account';

	const html = `
<!DOCTYPE html>
<html>
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>Verify your email</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
	<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f4f4f5;">
		<tr>
			<td align="center" style="padding: 40px 20px;">
				<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 480px; background-color: #ffffff; border-radius: 12px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
					<tr>
						<td style="padding: 40px 32px; text-align: center;">
							<h1 style="margin: 0 0 8px; font-size: 24px; font-weight: 700; color: #18181b;">pumps.gg</h1>
							<p style="margin: 0 0 32px; font-size: 14px; color: #71717a;">Guernsey Fuel Prices</p>

							<h2 style="margin: 0 0 16px; font-size: 20px; font-weight: 600; color: #18181b;">Verify your email</h2>
							<p style="margin: 0 0 24px; font-size: 15px; color: #52525b; line-height: 1.5;">
								Enter this code to verify your email address and complete your registration:
							</p>

							<div style="background-color: #f4f4f5; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
								<span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #0ea5e9;">${code}</span>
							</div>

							<p style="margin: 0; font-size: 13px; color: #a1a1aa;">
								This code expires in 15 minutes.<br>
								If you didn't create an account, you can ignore this email.
							</p>
						</td>
					</tr>
					<tr>
						<td style="padding: 24px 32px; background-color: #fafafa; border-top: 1px solid #e4e4e7; border-radius: 0 0 12px 12px;">
							<p style="margin: 0; font-size: 12px; color: #a1a1aa; text-align: center;">
								&copy; ${new Date().getFullYear()} pumps.gg - Guernsey Fuel Prices
							</p>
						</td>
					</tr>
				</table>
			</td>
		</tr>
	</table>
</body>
</html>
`;

	const text = `
Verify your pumps.gg account

Your verification code is: ${code}

This code expires in 15 minutes.

If you didn't create an account, you can ignore this email.
`;

	return sendEmail({ to: email, subject, html, text });
}

export function generateVerificationCode(): string {
	return Math.floor(100000 + Math.random() * 900000).toString();
}
