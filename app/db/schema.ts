import { sql } from 'drizzle-orm';
import {
    check,
    date,
    doublePrecision,
    index,
    integer,
    pgTable,
    primaryKey,
    text,
    timestamp,
    uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';

export * from './auth-schema';

export const holidays = pgTable(
    'holidays',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        title: text('title').notNull(),
        startDate: date('start_date').notNull(),
        endDate: date('end_date').notNull(),
        ownerId: text('owner_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        numberAccommodations: integer('number_accommodations').notNull().default(1),
        numberRooms: integer('number_rooms').notNull().default(1),
        maxPrice: doublePrecision('max_price').notNull().default(0),
        maxDistance: doublePrecision('max_distance').notNull().default(0),
        maxTravelTime: doublePrecision('max_travel_time').notNull().default(0),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [
        index('holidays_owner_id_idx').on(table.ownerId),
        check('holidays_dates_check', sql`${table.endDate} >= ${table.startDate}`),
    ]
);

/**
 * Participants are invited by email and may not have an account yet.
 * Access is granted to any signed-in user whose verified email matches.
 */
export const holidayParticipants = pgTable(
    'holiday_participants',
    {
        holidayId: uuid('holiday_id')
            .notNull()
            .references(() => holidays.id, { onDelete: 'cascade' }),
        email: text('email').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [
        primaryKey({ columns: [table.holidayId, table.email] }),
        index('holiday_participants_email_idx').on(table.email),
        check('holiday_participants_email_lowercase', sql`${table.email} = lower(${table.email})`),
    ]
);

export const accommodations = pgTable(
    'accommodations',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        holidayId: uuid('holiday_id')
            .notNull()
            .references(() => holidays.id, { onDelete: 'cascade' }),
        name: text('name').notNull(),
        rooms: integer('rooms').notNull(),
        price: doublePrecision('price').notNull(),
        distance: doublePrecision('distance').notNull(),
        travelTime: doublePrecision('travel_time').notNull(),
        description: text('description'),
        website: text('website'),
        addedBy: text('added_by').references(() => user.id, { onDelete: 'set null' }),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [index('accommodations_holiday_id_idx').on(table.holidayId)]
);

/** One row per vote: concurrent votes can't overwrite each other. */
export const votes = pgTable(
    'votes',
    {
        accommodationId: uuid('accommodation_id')
            .notNull()
            .references(() => accommodations.id, { onDelete: 'cascade' }),
        userId: text('user_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [
        primaryKey({ columns: [table.accommodationId, table.userId] }),
        index('votes_user_id_idx').on(table.userId),
    ]
);
