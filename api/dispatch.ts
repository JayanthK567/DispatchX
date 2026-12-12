import type { VercelRequest, VercelResponse } from "@vercel/node";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { assignments, incidentLogs, incidents, units } from "../db/schema.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { incidentId, unitId, etaSeconds } = req.body ?? {};
    if (!incidentId || !unitId) {
      return res.status(400).json({ error: "incidentId and unitId are required" });
    }

    const [unit] = await db.select().from(units).where(eq(units.id, Number(unitId)));
    if (!unit) {
      return res.status(404).json({ error: "Unit not found" });
    }
    if (unit.status !== "AVAILABLE") {
      return res.status(409).json({ error: `Unit ${unit.callsign} is already ${unit.status}` });
    }

    const [incident] = await db
      .select()
      .from(incidents)
      .where(eq(incidents.id, Number(incidentId)));
    if (!incident || incident.status === "RESOLVED") {
      return res.status(404).json({ error: "Active incident not found" });
    }

    const safeEta = Math.max(30, Math.round(Number(etaSeconds) || 300));

    await db
      .update(units)
      .set({ status: "DISPATCHED" })
      .where(eq(units.id, unit.id));

    await db
      .update(incidents)
      .set({ status: "ACTIVE" })
      .where(eq(incidents.id, incident.id));

    const [assignment] = await db
      .insert(assignments)
      .values({
        incidentId: incident.id,
        unitId: unit.id,
        etaSeconds: safeEta,
      })
      .returning();

    const etaMins = Math.max(1, Math.round(safeEta / 60));
    await db.insert(incidentLogs).values({
      incidentId: incident.id,
      message: `${unit.callsign} (${unit.station}) dispatched to "${incident.title}" — ETA ~${etaMins} min.`,
    });

    return res.status(200).json({ assignment });
  } catch (error) {
    console.error("Error dispatching unit:", error);
    return res.status(500).json({ error: "Failed to dispatch unit" });
  }
}
