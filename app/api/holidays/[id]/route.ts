import { db } from '@/db';
import { accommodations, holidayParticipants, holidays, user, votes } from '@/db/schema';
import {
    getAccommodationsDTO,
    getHolidayForUser,
    getParticipants,
    handle,
    HttpError,
    parseBody,
    requireUser,
    toHolidayDTO,
} from '@/lib/api';
import { and, eq, inArray, notInArray } from 'drizzle-orm';
import { z } from 'zod';

type Context = { params: Promise<{ id: string }> };

/** Holiday detail with its accommodations, for participants only. */
export const GET = handle(async (request, { params }: Context) => {
    const currentUser = await requireUser(request);
    const holiday = await getHolidayForUser((await params).id, currentUser);

    const [participants, accommodationsDTO] = await Promise.all([
        getParticipants(holiday.id),
        getAccommodationsDTO(holiday.id),
    ]);

    return Response.json({ holiday: toHolidayDTO(holiday, participants), accommodations: accommodationsDTO });
});

const nonNegative = z.number().finite().min(0);

const updateSchema = z
    .object({
        title: z.string().trim().min(1).max(200),
        start_date: z.iso.date(),
        end_date: z.iso.date(),
        number_accommodations: z.number().int().min(1),
        number_rooms: z.number().int().min(1),
        max_price: nonNegative,
        max_distance: nonNegative,
        max_travel_time: nonNegative,
        participants: z.array(z.email()).max(50),
    })
    .partial()
    .strict();

/** Owner-only update. `participants` replaces the whole list; the owner always stays in it. */
export const PATCH = handle(async (request, { params }: Context) => {
    const currentUser = await requireUser(request);
    const holiday = await getHolidayForUser((await params).id, currentUser);
    if (holiday.ownerId !== currentUser.id) {
        throw new HttpError(403, 'Only the organiser can edit this holiday');
    }
    const body = await parseBody(request, updateSchema);

    const startDate = body.start_date ?? holiday.startDate;
    const endDate = body.end_date ?? holiday.endDate;
    if (endDate < startDate) {
        throw new HttpError(400, 'End date must be on or after start date');
    }

    await db.transaction(async (tx) => {
        const fields = {
            title: body.title,
            startDate: body.start_date,
            endDate: body.end_date,
            numberAccommodations: body.number_accommodations,
            numberRooms: body.number_rooms,
            maxPrice: body.max_price,
            maxDistance: body.max_distance,
            maxTravelTime: body.max_travel_time,
        };
        if (Object.values(fields).some((value) => value !== undefined)) {
            await tx.update(holidays).set(fields).where(eq(holidays.id, holiday.id));
        }

        if (body.participants) {
            const emails = [...new Set([currentUser.email, ...body.participants.map((e) => e.trim().toLowerCase())])];

            const removed = await tx
                .delete(holidayParticipants)
                .where(and(eq(holidayParticipants.holidayId, holiday.id), notInArray(holidayParticipants.email, emails)))
                .returning({ email: holidayParticipants.email });

            await tx
                .insert(holidayParticipants)
                .values(emails.map((email) => ({ holidayId: holiday.id, email })))
                .onConflictDoNothing();

            // People removed from the trip no longer count in its votes.
            if (removed.length) {
                await tx.delete(votes).where(
                    and(
                        inArray(
                            votes.accommodationId,
                            tx.select({ id: accommodations.id }).from(accommodations).where(eq(accommodations.holidayId, holiday.id))
                        ),
                        inArray(
                            votes.userId,
                            tx.select({ id: user.id }).from(user).where(inArray(user.email, removed.map((r) => r.email)))
                        )
                    )
                );
            }
        }
    });

    const [updated] = await db.select().from(holidays).where(eq(holidays.id, holiday.id));
    return Response.json(toHolidayDTO(updated, await getParticipants(holiday.id)));
});

export const DELETE = handle(async (request, { params }: Context) => {
    const currentUser = await requireUser(request);
    const holiday = await getHolidayForUser((await params).id, currentUser);
    if (holiday.ownerId !== currentUser.id) {
        throw new HttpError(403, 'Only the organiser can delete this holiday');
    }
    await db.delete(holidays).where(eq(holidays.id, holiday.id));
    return new Response(null, { status: 204 });
});
