import {
  pgTable,
  serial,
  text,
  doublePrecision,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";

export const stations = pgTable("stations", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  department: text("department").notNull(), // "HOSPITAL" | "FIRE_DEPT" | "POLICE_STATION"
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
});

export const units = pgTable("units", {
  id: serial("id").primaryKey(),
  stationId: integer("station_id").references(() => stations.id, { onDelete: "set null" }),
  callsign: text("callsign").notNull().unique(),
  type: text("type").notNull(), // "EMS" | "FIRE" | "POLICE"
  station: text("station").notNull(),
  vehicleModel: text("vehicle_model").notNull().default("Emergency Response Unit"),
  plateNumber: text("plate_number").notNull().default("TG 09 PA 1120"),
  crewCount: integer("crew_count").notNull().default(3),
  equipment: text("equipment").notNull().default("Standard Tactical Kit"),
  imageUrl: text("image_url").notNull().default("/vehicles/police-interceptor.svg"),
  status: text("status").notNull().default("AVAILABLE"), // "AVAILABLE" | "DISPATCHED" | "ON_SCENE"
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
});

export const incidents = pgTable("incidents", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  recommendation: text("recommendation").notNull().default(""),
  priority: text("priority").notNull(), // "CRITICAL" | "HIGH" | "LOW"
  requiredType: text("required_type").notNull(), // Primary service: "EMS" | "FIRE" | "POLICE"
  requiredTypes: text("required_types").notNull().default("POLICE"), // Comma-separated e.g. "POLICE,EMS"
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
