import type { VercelRequest, VercelResponse } from "@vercel/node";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../db/index.js";
import { assignments, incidentLogs, incidents, units } from "../db/schema.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { incidentId } = req.body ?? {};
    if (!incidentId) {
      return res.status(400).json({ error: "incidentId is required" });
    }

    const id = Number(incidentId);
    const [incident] = await db.select().from(incidents).where(eq(incidents.id, id));
    if (!incident) {
      return res.status(404).json({ error: "Incident not found" });
    }

    const activeAssignments = await db
      .select()
      .from(assignments)
      .where(and(eq(assignments.incidentId, id), isNull(assignments.clearedAt)));

    const now = new Date();

    if (activeAssignments.length > 0) {
      const unitIds = activeAssignments.map((a) => a.unitId);

      await db
        .update(assignments)
        .set({ clearedAt: now })
        .where(and(eq(assignments.incidentId, id), isNull(assignments.clearedAt)));

      await db
        .update(units)
        .set({ status: "AVAILABLE" })
        .where(inArray(units.id, unitIds));
    }

    await db
      .update(incidents)
      .set({ status: "RESOLVED", resolvedAt: now })
      .where(eq(incidents.id, id));

    await db.insert(incidentLogs).values({
      incidentId: id,
      message: `Incident "${incident.title}" marked RESOLVED — ${activeAssignments.length} unit(s) cleared.`,
    });

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Error resolving incident:", error);
    return res.status(500).json({ error: "Failed to resolve incident" });
  }
}
