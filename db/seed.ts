import "dotenv/config";
import { eq } from "drizzle-orm";
import { db } from "./index.js";
import { stations, units } from "./schema.js";

async function seed() {
  console.log("Seeding Hyderabad offices & assigned vehicles...");

  const legacyCallsigns = [
    "MED-101", "MED-102", "MED-103", "MED-104",
    "FIRE-01", "FIRE-02", "FIRE-03",
    "HYD-PD1", "HYD-PD2", "HYD-PD3", "HYD-PD4", "HYD-PD5",
  ];
  for (const old of legacyCallsigns) {
    await db.delete(units).where(eq(units.callsign, old));
  }

  const officeList = [
    // Hospitals
    { name: "Apollo Trauma Hub, Jubilee Hills", department: "HOSPITAL", lat: 17.4156, lng: 78.4126 },
    { name: "NIMS Emergency Wing, Punjagutta", department: "HOSPITAL", lat: 17.4216, lng: 78.4521 },
    { name: "Gandhi Hospital Casualty, Secunderabad", department: "HOSPITAL", lat: 17.4241, lng: 78.5048 },
    { name: "Care Hospital ORR Post, Gachibowli", department: "HOSPITAL", lat: 17.4265, lng: 78.3746 },

    // Fire Stations
    { name: "Madhapur Fire & Rescue Station", department: "FIRE_DEPT", lat: 17.4483, lng: 78.3915 },
    { name: "Jubilee Hills Fire Outpost", department: "FIRE_DEPT", lat: 17.4239, lng: 78.4312 },
    { name: "Secunderabad Central Fire Station", department: "FIRE_DEPT", lat: 17.4416, lng: 78.4872 },

    // Police Stations
    { name: "Gachibowli PS (Cyberabad)", department: "POLICE_STATION", lat: 17.4401, lng: 78.3489 },
    { name: "Banjara Hills PS (West Zone)", department: "POLICE_STATION", lat: 17.4138, lng: 78.4485 },
    { name: "Begumpet PS (North Zone)", department: "POLICE_STATION", lat: 17.4447, lng: 78.4664 },
    { name: "Kukatpally Housing Board PS", department: "POLICE_STATION", lat: 17.4948, lng: 78.3996 },
    { name: "Charminar PS (South Zone)", department: "POLICE_STATION", lat: 17.3616, lng: 78.4747 },
  ];

  const stationMap = new Map<string, { id: number; lat: number; lng: number }>();

  for (const office of officeList) {
    const [saved] = await db
      .insert(stations)
      .values(office)
      .onConflictDoUpdate({
        target: stations.name,
        set: { department: office.department, lat: office.lat, lng: office.lng },
      })
      .returning();
    stationMap.set(saved.name, { id: saved.id, lat: saved.lat, lng: saved.lng });
  }

  const fleet = [
    // Hospital Assigned EMS Units
    {
      callsign: "108-ALS-JH1",
      type: "EMS",
      station: "Apollo Trauma Hub, Jubilee Hills",
      vehicleModel: "Force Traveller 3350 ALS",
      plateNumber: "TG 09 UA 1081",
      crewCount: 3,
      equipment: "ICU Ventilator, Biphasic Defibrillator",
      imageUrl: "/vehicles/ems-als.svg",
    },
    {
      callsign: "108-BLS-JH2",
      type: "EMS",
      station: "Apollo Trauma Hub, Jubilee Hills",
      vehicleModel: "Tata Winger BLS",
      plateNumber: "TG 09 UA 1082",
      crewCount: 2,
      equipment: "AED, Trauma Splint Kit, Oxygen",
      imageUrl: "/vehicles/ems-bls.svg",
    },
    {
      callsign: "108-ALS-PJ1",
      type: "EMS",
      station: "NIMS Emergency Wing, Punjagutta",
      vehicleModel: "Force Traveller 3350 ALS",
      plateNumber: "TS 09 UB 4412",
      crewCount: 3,
      equipment: "Portable ECG, Spinal Board, Oxygen",
      imageUrl: "/vehicles/ems-als.svg",
    },
    {
      callsign: "108-BLS-PJ2",
      type: "EMS",
      station: "NIMS Emergency Wing, Punjagutta",
      vehicleModel: "Tata Winger BLS",
      plateNumber: "TS 09 UB 4415",
      crewCount: 2,
      equipment: "AED, Stretcher, Pulse Oximeter",
      imageUrl: "/vehicles/ems-bls.svg",
    },
    {
      callsign: "108-BLS-SC1",
      type: "EMS",
      station: "Gandhi Hospital Casualty, Secunderabad",
      vehicleModel: "Tata Winger BLS",
      plateNumber: "TS 10 UA 8820",
      crewCount: 2,
      equipment: "AED, Trauma Kit, Stretcher",
      imageUrl: "/vehicles/ems-bls.svg",
    },
    {
      callsign: "108-ALS-SC2",
      type: "EMS",
      station: "Gandhi Hospital Casualty, Secunderabad",
      vehicleModel: "Force Traveller 3350 ALS",
      plateNumber: "TS 10 UA 8824",
      crewCount: 3,
      equipment: "Ventilator, Defibrillator, Syringe Pump",
      imageUrl: "/vehicles/ems-als.svg",
    },
    {
      callsign: "108-ALS-GB1",
      type: "EMS",
      station: "Care Hospital ORR Post, Gachibowli",
      vehicleModel: "Force Traveller 3350 ALS",
      plateNumber: "TG 07 UC 9108",
      crewCount: 3,
      equipment: "Transport Ventilator, Burn Care Kit",
      imageUrl: "/vehicles/ems-als.svg",
    },

    // Fire Station Assigned Units
    {
      callsign: "TG-FR-MDP1",
      type: "FIRE",
      station: "Madhapur Fire & Rescue Station",
      vehicleModel: "Ashok Leyland 4500L Tender",
      plateNumber: "TG 07 FA 0101",
      crewCount: 6,
      equipment: "4500L Tank, High-Pressure Pump, Cutter",
      imageUrl: "/vehicles/fire-tender.svg",
    },
    {
      callsign: "TG-FR-MDP2",
      type: "FIRE",
      station: "Madhapur Fire & Rescue Station",
      vehicleModel: "Mahindra Bolero RIV",
      plateNumber: "TG 07 FA 0104",
      crewCount: 4,
      equipment: "Water Mist, SCBA Sets, Thermal Cam",
      imageUrl: "/vehicles/fire-riv.svg",
    },
    {
      callsign: "TG-FR-JBH1",
      type: "FIRE",
      station: "Jubilee Hills Fire Outpost",
      vehicleModel: "Mahindra Bolero RIV",
      plateNumber: "TS 09 FA 0214",
      crewCount: 4,
      equipment: "Water Mist System, SCBA Breathing Sets",
      imageUrl: "/vehicles/fire-riv.svg",
    },
    {
      callsign: "TG-FR-SEC1",
      type: "FIRE",
      station: "Secunderabad Central Fire Station",
      vehicleModel: "Ashok Leyland Foam Tender",
      plateNumber: "TS 10 FA 0309",
      crewCount: 6,
      equipment: "3000L Water + 1000L Foam, Hazmat Suits",
      imageUrl: "/vehicles/fire-tender.svg",
    },
    {
      callsign: "TG-FR-SEC2",
      type: "FIRE",
      station: "Secunderabad Central Fire Station",
      vehicleModel: "Mahindra Bolero RIV",
      plateNumber: "TS 10 FA 0312",
      crewCount: 4,
      equipment: "Hydraulic Spreader, Thermal Imager",
      imageUrl: "/vehicles/fire-riv.svg",
    },

    // Police Station Assigned Units
    {
      callsign: "CYB-INT-01",
      type: "POLICE",
      station: "Gachibowli PS (Cyberabad)",
      vehicleModel: "Toyota Innova Interceptor",
      plateNumber: "TG 07 PA 1121",
      crewCount: 4,
      equipment: "ANPR Cam, Laser Speed Gun, Trauma Bag",
      imageUrl: "/vehicles/police-interceptor.svg",
    },
    {
      callsign: "CYB-PCR-02",
      type: "POLICE",
      station: "Gachibowli PS (Cyberabad)",
      vehicleModel: "Mahindra Bolero Rakshak",
      plateNumber: "TG 07 PA 1125",
      crewCount: 4,
      equipment: "VHF Radio, Spike Strip, Barricades",
      imageUrl: "/vehicles/police-patrol.svg",
    },
    {
      callsign: "HYD-PCR-03",
      type: "POLICE",
      station: "Banjara Hills PS (West Zone)",
      vehicleModel: "Mahindra Bolero Rakshak",
      plateNumber: "TS 09 PA 2408",
      crewCount: 4,
      equipment: "VHF Digital Radio, Crowd Control Gear",
      imageUrl: "/vehicles/police-patrol.svg",
    },
    {
      callsign: "HYD-INT-04",
      type: "POLICE",
      station: "Banjara Hills PS (West Zone)",
      vehicleModel: "Toyota Innova Interceptor",
      plateNumber: "TS 09 PA 2411",
      crewCount: 3,
      equipment: "Body Cams, Breathalyzer, First-Aid",
      imageUrl: "/vehicles/police-interceptor.svg",
    },
    {
      callsign: "HYD-INT-05",
      type: "POLICE",
      station: "Begumpet PS (North Zone)",
      vehicleModel: "Toyota Innova PCR",
      plateNumber: "TS 10 PA 3319",
      crewCount: 4,
      equipment: "Body-Worn Cams, Breathalyzer, Cones",
      imageUrl: "/vehicles/police-interceptor.svg",
    },
    {
      callsign: "CYB-PCR-06",
      type: "POLICE",
      station: "Kukatpally Housing Board PS",
      vehicleModel: "Mahindra Bolero Rakshak",
      plateNumber: "TG 08 PA 4712",
      crewCount: 4,
      equipment: "MDT Terminal, Searchlight, Rescue Rope",
      imageUrl: "/vehicles/police-patrol.svg",
    },
    {
      callsign: "HYD-PCR-07",
      type: "POLICE",
      station: "Charminar PS (South Zone)",
      vehicleModel: "Mahindra Bolero Rakshak",
      plateNumber: "TS 12 PA 5510",
      crewCount: 4,
      equipment: "PA Loudhailer, Body Cams, Crowd Kit",
      imageUrl: "/vehicles/police-patrol.svg",
    },
  ];

  for (const unit of fleet) {
    const st = stationMap.get(unit.station)!;
    await db
      .insert(units)
      .values({
        ...unit,
        stationId: st.id,
        lat: st.lat,
        lng: st.lng,
      })
      .onConflictDoUpdate({
        target: units.callsign,
        set: {
          stationId: st.id,
          type: unit.type,
          station: unit.station,
          vehicleModel: unit.vehicleModel,
          plateNumber: unit.plateNumber,
          crewCount: unit.crewCount,
          equipment: unit.equipment,
          imageUrl: unit.imageUrl,
          lat: st.lat,
          lng: st.lng,
        },
      });
  }

  console.log("12 Hyderabad offices & 19 vehicles synced!");
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
