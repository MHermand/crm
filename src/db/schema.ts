import { sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// ─── Comptes et sessions ────────────────────────────────────────────

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

/** Session ouverte : on ne stocke que l'empreinte SHA-256 du jeton du cookie. */
export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

/** Le compte Google relié par un utilisateur pour créer ses rendez-vous. */
export const googleAccounts = pgTable("google_accounts", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  /** Chiffré (AES-256-GCM, clé dérivée d'AUTH_SECRET). */
  refreshToken: text("refresh_token").notNull(),
  calendarId: text("calendar_id").notNull().default("primary"),
  connectedAt: timestamp("connected_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── CRM ────────────────────────────────────────────────────────────

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    firstName: text("first_name"),
    lastName: text("last_name"),
    email: text("email"),
    phone: text("phone"),
    company: text("company"),
    jobTitle: text("job_title"),
    linkedinUrl: text("linkedin_url"),
    website: text("website"),
    city: text("city"),
    /** Canal d'acquisition (« Recommandation », « Salon »…), texte libre. */
    source: text("source"),
    /** Étape du pipeline : voir src/lib/pipeline.ts. */
    status: text("status").notNull().default("nouveau"),
    notes: text("notes"),
    /** La prochaine action prévue : posée par une interaction, effacée quand
     *  on la marque comme faite. */
    nextAction: text("next_action"),
    nextActionAt: timestamp("next_action_at", { withTimezone: true }),
    /** Date du dernier échange (hors changements de statut), tenue par l'app. */
    lastInteractionAt: timestamp("last_interaction_at", { withTimezone: true }),
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("leads_status_idx").on(t.status), index("leads_next_action_at_idx").on(t.nextActionAt)],
);

export const interactions = pgTable(
  "interactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    /** Voir INTERACTION_TYPES dans src/lib/interactions.ts. */
    type: text("type").notNull(),
    comment: text("comment"),
    /** Quand l'échange a eu lieu (par défaut : au moment de la saisie). */
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    statusBefore: text("status_before"),
    statusAfter: text("status_after"),
    nextAction: text("next_action"),
    nextActionAt: timestamp("next_action_at", { withTimezone: true }),
    /** Événements Google créés depuis cette interaction. */
    googleReminderUrl: text("google_reminder_url"),
    googleMeetingUrl: text("google_meeting_url"),
    meetUrl: text("meet_url"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("interactions_lead_idx").on(t.leadId, t.occurredAt)],
);

/** Les badges de qualification, configurables dans les Paramètres. */
export const badges = pgTable("badges", {
  id: uuid("id").primaryKey().defaultRandom(),
  label: text("label").notNull(),
  /** Clé d'une icône du catalogue (src/lib/badge-icons.ts). */
  icon: text("icon").notNull(),
  /** Clé d'une couleur du catalogue (src/lib/badge-colors.ts). */
  color: text("color").notNull(),
  description: text("description"),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
});

export const leadBadges = pgTable(
  "lead_badges",
  {
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    badgeId: uuid("badge_id")
      .notNull()
      .references(() => badges.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.leadId, t.badgeId] })],
);

/** Réglages de l'espace, en clé → valeur JSON (voir src/lib/settings.ts). */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
});

export type User = typeof users.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type NewLead = typeof leads.$inferInsert;
export type Interaction = typeof interactions.$inferSelect;
export type Badge = typeof badges.$inferSelect;
