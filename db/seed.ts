import "dotenv/config";
import { db } from "./index";
import { units, incidents, incidentLogs } from "./schema";

async function seed() {
  console.log("Seeding Hyderabad emergency fleet...");

  const fleet = [
    // EMS Units (Hospitals)
    { callsign: "MED-101", type: "EMS", station: "Apollo Jubilee Hills", lat: 17.4156, lng: 78.4126 },
    { callsign: "MED-102", type: "EMS", station: "NIMS Punjagutta", lat: 17.4216, lng: 78.4521 },
    { callsign: "MED-103", type: "EMS", station: "Gandhi Hospital Secunderabad", lat: 17.4241, lng: 78.5048 },
    { callsign: "MED-104", type: "EMS", station: "Care Hospital Gachibowli", lat: 17.4265, lng: 78.3746 },

    // Fire Units
    { callsign: "FIRE-01", type: "FIRE", station: "Madhapur Fire Station", lat: 17.4483, lng: 78.3915 },
    { callsign: "FIRE-02", type: "FIRE", station: "Jubilee Hills Fire Station", lat: 17.4239, lng: 78.4312 },
    { callsign: "FIRE-03", type: "FIRE", station: "Secunderabad Fire Station", lat: 17.4416, lng: 78.4872 },

    // Police Units
    { callsign: "HYD-PD1", type: "POLICE", station: "Gachibowli PS", lat: 17.4401, lng: 78.3489 },
    { callsign: "HYD-PD2", type: "POLICE", station: "Banjara Hills PS", lat: 17.4138, lng: 78.4485 },
    { callsign: "HYD-PD3", type: "POLICE", station: "Begumpet PS", lat: 17.4447, lng: 78.4664 },
    { callsign: "HYD-PD4", type: "POLICE", station: "Kukatpally PS", lat: 17.4948, lng: 78.3996 },
    { callsign: "HYD-PD5", type: "POLICE", station: "Charminar PS", lat: 17.3616, lng: 78.4747 },
  ];

  await db.insert(units).values(fleet).onConflictDoNothing();

  const [initialIncident] = await db
    .insert(incidents)
    .values({
      title: "Multi-Vehicle Pileup on PVNR Expressway",
      description: "Caller reports 3 cars collided near Pillar 112, heavy traffic buildup and two injured drivers.",
      priority: "CRITICAL",
      requiredType: "EMS",
      address: "PVNR Expressway, Mehdipatnam, Hyderabad",
      lat: 17.3958,
      lng: 78.4312,
    })
    .returning();

  if (initialIncident) {
    await db.insert(incidentLogs).values({
      incidentId: initialIncident.id,
      message: "112/911 Emergency Call logged — awaiting unit dispatch.",
    });
  }

  console.log("Seed complete!");
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
