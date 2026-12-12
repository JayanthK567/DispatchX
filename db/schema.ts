import {
  pgTable,
  serial,
  text,
  doublePrecision,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";

export const units = pgTable("units", {
  id: serial("id").primaryKey(),
  callsign: text("callsign").notNull().unique(),
  type: text("type").notNull(), // "EMS" | "FIRE" | "POLICE"
  station: text("station").notNull(),
  status: text("status").notNull().default("AVAILABLE"), // "AVAILABLE" | "DISPATCHED" | "ON_SCENE"
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
});

export const incidents = pgTable("incidents", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  priority: text("priority").notNull(), // "CRITICAL" | "HIGH" | "LOW"
  requiredType: text("required_type").notNull(), // "EMS" | "FIRE" | "POLICE"
  status: text("status").notNull().default("PENDING"), // "PENDING" | "ACTIVE" | "RESOLVED"
  address: text("address").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  resolvedAt: timestamp("resolved_at"),
});

export const assignments = pgTable("assignments", {
  id: serial("id").primaryKey(),
  incidentId: integer("incident_id")
    .notNull()
    .references(() => incidents.id, { onDelete: "cascade" }),
  unitId: integer("unit_id")
    .notNull()
    .references(() => units.id, { onDelete: "cascade" }),
  etaSeconds: integer("eta_seconds"),
  dispatchedAt: timestamp("dispatched_at").defaultNow().notNull(),
  arrivedAt: timestamp("arrived_at"),
  clearedAt: timestamp("cleared_at"),
});

export const incidentLogs = pgTable("incident_logs", {
  id: serial("id").primaryKey(),
  incidentId: integer("incident_id")
    .notNull()
    .references(() => incidents.id, { onDelete: "cascade" }),
  message: text("message").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
