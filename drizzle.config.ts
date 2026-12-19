import { config } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

config({ path: '.env' });

if (!process.env.DATABASE_URL_UNPOOLED) {
    throw new Error('DATABASE_URL_UNPOOLED is not set');
}

export default defineConfig({
    schema: './app/db/schema.ts',
    out: './drizzle',
    dialect: 'postgresql',
    // Migrations need a direct (non-pooled) connection.
    dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED },
    strict: true,
});
