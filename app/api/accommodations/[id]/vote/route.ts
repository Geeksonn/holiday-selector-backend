import { db } from '@/db';
import { accommodations, votes } from '@/db/schema';
import { getHolidayForUser, handle, HttpError, requireUser, todayISO } from '@/lib/api';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

type Context = { params: Promise<{ id: string }> };

/** Resolves the accommodation and checks the user can still vote on its holiday. */
const getVotableAccommodation = async (request: Request, { params }: Context) => {
    const currentUser = await requireUser(request);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) {
        throw new HttpError(404, 'Accommodation not found');
    }
    const [accommodation] = await db.select().from(accommodations).where(eq(accommodations.id, id));
    if (!accommodation) {
        throw new HttpError(404, 'Accommodation not found');
    }
    const holiday = await getHolidayForUser(accommodation.holidayId, currentUser);
    if (holiday.startDate < todayISO()) {
        throw new HttpError(409, 'This holiday has already started');
    }
    return { currentUser, accommodation };
};

/** Idempotent: voting twice keeps a single vote. */
export const POST = handle(async (request, context: Context) => {
    const { currentUser, accommodation } = await getVotableAccommodation(request, context);
    await db
        .insert(votes)
        .values({ accommodationId: accommodation.id, userId: currentUser.id })
        .onConflictDoNothing();
    return new Response(null, { status: 204 });
});

export const DELETE = handle(async (request, context: Context) => {
    const { currentUser, accommodation } = await getVotableAccommodation(request, context);
    await db
        .delete(votes)
        .where(and(eq(votes.accommodationId, accommodation.id), eq(votes.userId, currentUser.id)));
    return new Response(null, { status: 204 });
});
