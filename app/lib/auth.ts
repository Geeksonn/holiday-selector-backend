import { db } from '@/db';
import * as schema from '@/db/schema';
import { sendEmail } from '@/lib/email';
import { expo } from '@better-auth/expo';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';

const APP_SCHEME = 'holidayselector://';

export const auth = betterAuth({
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    plugins: [expo()],
    trustedOrigins: [
        APP_SCHEME,
        // Expo Go / dev client origins, development only
        ...(process.env.NODE_ENV === 'development' ? ['exp://', 'exp://**'] : []),
    ],
    user: {
        additionalFields: {
            firstName: { type: 'string', required: true, input: true },
            lastName: { type: 'string', required: true, input: true },
        },
    },
    emailAndPassword: {
        enabled: true,
        minPasswordLength: 8,
        // Holidays are shared by email address, so an address must be proven before it grants access.
        requireEmailVerification: true,
        revokeSessionsOnPasswordReset: true,
        sendResetPassword: async ({ user, url }) => {
            await sendEmail({
                to: user.email,
                subject: 'Reset your Holiday Selector password',
                text: `Hi ${user.name},\n\nOpen this link on your phone to choose a new password:\n${url}\n\nIf you didn't ask for this, you can ignore this email.`,
            });
        },
    },
    emailVerification: {
        sendOnSignUp: true,
        autoSignInAfterVerification: true,
        sendVerificationEmail: async ({ user, url }) => {
            await sendEmail({
                to: user.email,
                subject: 'Confirm your Holiday Selector account',
                text: `Hi ${user.name},\n\nConfirm your email address to start planning holidays:\n${url}`,
            });
        },
    },
});

export type Session = typeof auth.$Infer.Session;
