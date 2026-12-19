import { db } from '@/db';
import { sql } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET() {
    const started = Date.now();
    try {
        const { rows } = await db.execute<{ database: string; now: string }>(
            sql`select current_database() as database, now() as now`
        );
        return Response.json({ status: 'ok', database: rows[0].database, now: rows[0].now, latencyMs: Date.now() - started });
    } catch (error) {
        console.error('Database health check failed:', error);
        return Response.json({ status: 'error' }, { status: 503 });
    }
}
