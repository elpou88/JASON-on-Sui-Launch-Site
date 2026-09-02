import { integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const manualNewsTable = pgTable("manual_news", {
  id: text("id").primaryKey(),
  category: text("category").notNull(),
  date: text("date").notNull(),
  title: text("title").notNull(),
  excerpt: text("excerpt").notNull(),
  detail: text("detail").notNull(),
  source: text("source").notNull(),
  sourceUrl: text("source_url").notNull(),
  imageUrl: text("image_url").notNull().default(""),
  color: text("color").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  engagement: integer("engagement").notNull().default(0),
});

export const crewTable = pgTable("crews", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  points: integer("points").notNull().default(100),
  proofCount: integer("proof_count").notNull().default(0),
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull(),
  lastActiveAt: timestamp("last_active_at", { withTimezone: true }).notNull(),
  proofKeys: jsonb("proof_keys").$type<string[]>().notNull().default([]),
});

export const scamCaseTable = pgTable("scam_cases", {
  id: text("id").primaryKey(),
  crewId: text("crew_id"),
  crewName: text("crew_name"),
  address: text("address").notNull(),
  targetAddress: text("target_address"),
  targetKind: text("target_kind"),
  targetType: text("target_type"),
  creatorAddress: text("creator_address"),
  creatorSource: text("creator_source"),
  previousTransaction: text("previous_transaction"),
  signals: jsonb("signals").$type<Array<{ label: string; status: string; detail: string }>>().notNull().default([]),
  balanceCount: integer("balance_count").notNull().default(0),
  outgoingCount: integer("outgoing_count").notNull().default(0),
  affectedCount: integer("affected_count").notNull().default(0),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull(),
  scanCount: integer("scan_count").notNull().default(1),
});

export const casinoRoundTable = pgTable("casino_rounds", {
  digest: text("digest").primaryKey(),
  playerAddress: text("player_address").notNull(),
  network: text("network").notNull(),
  packageId: text("package_id").notNull(),
  game: text("game").notNull(),
  asset: text("asset").notNull(),
  outcome: integer("outcome").notNull(),
  stake: text("stake").notNull(),
  payout: text("payout").notNull().default("0"),
  won: integer("won").notNull().default(0),
  chainRound: text("chain_round"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});