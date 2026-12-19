import { db } from '@/db';
import { holidayParticipants, holidays } from '@/db/schema';
import { handle, parseBody, requireUser, toHolidayDTO } from '@/lib/api';
import { asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';

/** Holidays the current user participates in, with their participants. */
export const GET = handle(async (request) => {
    const currentUser = await requireUser(request);

    const mine = db
        .select({ id: holidayParticipants.holidayId })
        .from(holidayParticipants)
        .where(eq(holidayParticipants.email, currentUser.email));

    const rows = await db
        .select({ holiday: holidays, email: holidayParticipants.email })
        .from(holidays)
        .innerJoin(holidayParticipants, eq(holidayParticipants.holidayId, holidays.id))
        .where(inArray(holidays.id, mine))
        .orderBy(asc(holidays.startDate), asc(holidays.id), asc(holidayParticipants.createdAt));

    const byId = new Map<string, { holiday: typeof holidays.$inferSelect; participants: string[] }>();
    for (const { holiday, email } of rows) {
        const entry = byId.get(holiday.id) ?? { holiday, participants: [] };
        entry.participants.push(email);
        byId.set(holiday.id, entry);
    }

    return Response.json([...byId.values()].map(({ holiday, participants }) => toHolidayDTO(holiday, participants)));
});

const createSchema = z
    .object({
        title: z.string().trim().min(1).max(200),
        start_date: z.iso.date(),
        end_date: z.iso.date(),
    })
    .refine((value) => value.end_date >= value.start_date, {
        message: 'End date must be on or after start date',
        path: ['end_date'],
    });

export const POST = handle(async (request) => {
    const currentUser = await requireUser(request);
    const body = await parseBody(request, createSchema);

    const holiday = await db.transaction(async (tx) => {
        const [created] = await tx
            .insert(holidays)
            .values({ title: body.title, startDate: body.start_date, endDate: body.end_date, ownerId: currentUser.id })
            .returning();
        await tx.insert(holidayParticipants).values({ holidayId: created.id, email: currentUser.email });
        return created;
    });

    return Response.json(toHolidayDTO(holiday, [currentUser.email]), { status: 201 });
});
