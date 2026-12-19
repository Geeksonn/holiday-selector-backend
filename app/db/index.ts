import { attachDatabasePool } from '@vercel/functions';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set');
}

// Pooled Neon connection (-pooler host) for app traffic.
// Migrations must use DATABASE_URL_UNPOOLED instead.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Lets Vercel Fluid compute close idle clients before a function instance is suspended.
attachDatabasePool(pool);

export const db = drizzle({ client: pool, schema });
