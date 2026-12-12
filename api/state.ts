import type { VercelRequest, VercelResponse } from "@vercel/node";
import { asc, desc, eq, isNull, ne } from "drizzle-orm";
import { db } from "../db/index.js";
import { assignments, incidentLogs, incidents, stations, units } from "../db/schema.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const [allStations, allUnits, activeIncidents, resolvedIncidents, activeAssignments, recentLogs] =
      await Promise.all([
        db.select().from(stations).orderBy(asc(stations.id)),
        db.select().from(units).orderBy(asc(units.id)),
        db
          .select()
          .from(incidents)
          .where(ne(incidents.status, "RESOLVED"))
          .orderBy(desc(incidents.createdAt)),
        db.select({ id: incidents.id }).from(incidents).where(eq(incidents.status, "RESOLVED")),
        db.select().from(assignments).where(isNull(assignments.clearedAt)),
        db.select().from(incidentLogs).orderBy(desc(incidentLogs.createdAt)).limit(25),
      ]);

    return res.status(200).json({
      stations: allStations,
      units: allUnits,
      incidents: activeIncidents,
      resolvedCount: resolvedIncidents.length,
      assignments: activeAssignments,
      logs: recentLogs,
    });
  } catch (error) {
    console.error("Error fetching state:", error);
    return res.status(500).json({ error: "Failed to load dispatch state" });
  }
}
