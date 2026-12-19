import { db } from '@/db';
import { accommodations } from '@/db/schema';
import { getHolidayForUser, handle, HttpError, parseBody, requireUser, todayISO } from '@/lib/api';
import { z } from 'zod';

type Context = { params: Promise<{ id: string }> };

const nonNegative = z.number().finite().min(0);

const createSchema = z.object({
    name: z.string().trim().min(1).max(200),
    rooms: z.number().int().min(1),
    price: nonNegative,
    distance: nonNegative,
    travel_time: nonNegative,
    description: z.string().trim().max(2000).optional().nullable(),
    // The app's form sends '' when the field is left empty.
    website: z.union([z.url({ protocol: /^https?$/ }), z.literal('')]).optional().nullable(),
});

/** Any participant can propose an accommodation until the holiday has started. */
export const POST = handle(async (request, { params }: Context) => {
    const currentUser = await requireUser(request);
    const holiday = await getHolidayForUser((await params).id, currentUser);
    if (holiday.startDate < todayISO()) {
        throw new HttpError(409, 'This holiday has already started');
    }
    const body = await parseBody(request, createSchema);

    const [created] = await db
        .insert(accommodations)
        .values({
            holidayId: holiday.id,
            name: body.name,
            rooms: body.rooms,
            price: body.price,
            distance: body.distance,
            travelTime: body.travel_time,
            description: body.description || null,
            website: body.website || null,
            addedBy: currentUser.id,
        })
        .returning();

    return Response.json(
        {
            id: created.id,
            holiday_id: created.holidayId,
            name: created.name,
            rooms: created.rooms,
            price: created.price,
            distance: created.distance,
            travel_time: created.travelTime,
            description: created.description,
            website: created.website,
            added_by: currentUser.email,
            votes: [],
            created_at: created.createdAt.toISOString(),
        },
        { status: 201 }
    );
});
