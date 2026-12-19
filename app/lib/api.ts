import { db } from '@/db';
import { accommodations, holidayParticipants, holidays, user, votes } from '@/db/schema';
import { auth } from '@/lib/auth';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';

export class HttpError extends Error {
    constructor(
        public status: number,
        message: string
    ) {
        super(message);
    }
}

type Handler<Ctx> = (request: Request, context: Ctx) => Promise<Response>;

/** Turns thrown HttpErrors and validation errors into JSON responses. */
export const handle =
    <Ctx>(handler: Handler<Ctx>): Handler<Ctx> =>
    async (request, context) => {
        try {
            return await handler(request, context);
        } catch (error) {
            if (error instanceof HttpError) {
                return Response.json({ error: error.message }, { status: error.status });
            }
            if (error instanceof z.ZodError) {
                return Response.json({ error: 'Invalid request', issues: error.issues }, { status: 400 });
            }
            console.error(error);
            return Response.json({ error: 'Internal server error' }, { status: 500 });
        }
    };

export type CurrentUser = { id: string; email: string };

export const requireUser = async (request: Request): Promise<CurrentUser> => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session || !session.user.emailVerified) {
        throw new HttpError(401, 'Not authenticated');
    }
    return { id: session.user.id, email: session.user.email.toLowerCase() };
};

export const parseBody = async <T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> => {
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        throw new HttpError(400, 'Invalid JSON body');
    }
    return schema.parse(body);
};

export const todayISO = () => new Date().toISOString().slice(0, 10);

type HolidayRow = typeof holidays.$inferSelect;

/** API shape kept identical to what the mobile app already consumes. */
export const toHolidayDTO = (holiday: HolidayRow, participants: string[]) => ({
    id: holiday.id,
    title: holiday.title,
    start_date: holiday.startDate,
    end_date: holiday.endDate,
    participants,
    number_accommodations: holiday.numberAccommodations,
    number_rooms: holiday.numberRooms,
    max_price: holiday.maxPrice,
    max_distance: holiday.maxDistance,
    max_travel_time: holiday.maxTravelTime,
    user_id: holiday.ownerId,
    created_at: holiday.createdAt.toISOString(),
});

export const getParticipants = async (holidayId: string) => {
    const rows = await db
        .select({ email: holidayParticipants.email })
        .from(holidayParticipants)
        .where(eq(holidayParticipants.holidayId, holidayId))
        .orderBy(asc(holidayParticipants.createdAt));
    return rows.map((row) => row.email);
};

/**
 * Loads a holiday the current user participates in.
 * Responds 404 (not 403) otherwise, so holiday ids can't be probed.
 */
export const getHolidayForUser = async (holidayId: string, currentUser: CurrentUser) => {
    if (!z.uuid().safeParse(holidayId).success) {
        throw new HttpError(404, 'Holiday not found');
    }
    const [row] = await db
        .select({ holiday: holidays })
        .from(holidays)
        .innerJoin(
            holidayParticipants,
            and(eq(holidayParticipants.holidayId, holidays.id), eq(holidayParticipants.email, currentUser.email))
        )
        .where(eq(holidays.id, holidayId));
    if (!row) {
        throw new HttpError(404, 'Holiday not found');
    }
    return row.holiday;
};

export const getAccommodationsDTO = async (holidayId: string) => {
    const rows = await db
        .select({ accommodation: accommodations, addedByEmail: user.email })
        .from(accommodations)
        .leftJoin(user, eq(user.id, accommodations.addedBy))
        .where(eq(accommodations.holidayId, holidayId))
        .orderBy(asc(accommodations.createdAt));

    const ids = rows.map((row) => row.accommodation.id);
    const voteRows = ids.length
        ? await db
              .select({ accommodationId: votes.accommodationId, email: user.email })
              .from(votes)
              .innerJoin(user, eq(user.id, votes.userId))
              .where(inArray(votes.accommodationId, ids))
              .orderBy(asc(votes.createdAt))
        : [];

    return rows
        .map(({ accommodation, addedByEmail }) => ({
            id: accommodation.id,
            holiday_id: accommodation.holidayId,
            name: accommodation.name,
            rooms: accommodation.rooms,
            price: accommodation.price,
            distance: accommodation.distance,
            travel_time: accommodation.travelTime,
            description: accommodation.description,
            website: accommodation.website,
            added_by: addedByEmail,
            votes: voteRows.filter((vote) => vote.accommodationId === accommodation.id).map((vote) => vote.email),
            created_at: accommodation.createdAt.toISOString(),
        }))
        .sort((a, b) => b.votes.length - a.votes.length);
};
