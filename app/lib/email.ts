type Email = {
    to: string;
    subject: string;
    text: string;
};

/**
 * Sends a transactional email through Resend's HTTP API.
 * Without RESEND_API_KEY (local development), the email is logged instead so flows stay testable.
 */
export const sendEmail = async ({ to, subject, text }: Email) => {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
        if (process.env.NODE_ENV === 'production') {
            throw new Error('RESEND_API_KEY is not set');
        }
        console.info(`[email:dev] To: ${to}\nSubject: ${subject}\n\n${text}`);
        return;
    }

    const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            from: process.env.EMAIL_FROM ?? 'Holiday Selector <onboarding@resend.dev>',
            to,
            subject,
            text,
        }),
    });
    if (!response.ok) {
        throw new Error(`Resend error ${response.status}: ${await response.text()}`);
    }
};
