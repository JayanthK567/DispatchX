import "dotenv/config";
import { eq } from "drizzle-orm";
import { db } from "./index.js";
import { units } from "./schema.js";

async function seed() {
  console.log("Updating Hyderabad emergency fleet with realistic vehicles...");

  // Remove legacy placeholder callsigns if they exist
  const legacyCallsigns = [
    "MED-101", "MED-102", "MED-103", "MED-104",
    "FIRE-01", "FIRE-02", "FIRE-03",
    "HYD-PD1", "HYD-PD2", "HYD-PD3", "HYD-PD4", "HYD-PD5",
  ];
  for (const old of legacyCallsigns) {
    await db.delete(units).where(eq(units.callsign, old));
  }

  const fleet = [
    // EMS Units (108 EMRI & Major Hyderabad Trauma Centers)
    {
      callsign: "108-ALS-JH1",
      type: "EMS",
      station: "Apollo Trauma Hub, Jubilee Hills",
      vehicleModel: "Force Traveller 3350 ALS Cardiac",
      plateNumber: "TG 09 UA 1081",
      crewCount: 3,
      equipment: "ICU Ventilator, Biphasic Defibrillator, Syringe Pump",
      imageUrl: "/vehicles/ems-als.svg",
      lat: 17.4156,
      lng: 78.4126,
    },
    {
      callsign: "108-ALS-PJ2",
      type: "EMS",
      station: "NIMS Emergency Wing, Punjagutta",
      vehicleModel: "Force Traveller 3350 ALS Trauma",
      plateNumber: "TS 09 UB 4412",
      crewCount: 3,
      equipment: "Portable ECG, Spinal Board, Oxygen Manifold",
      imageUrl: "/vehicles/ems-als.svg",
      lat: 17.4216,
      lng: 78.4521,
    },
    {
      callsign: "108-BLS-SC3",
      type: "EMS",
      station: "Gandhi Hospital Casualty, Secunderabad",
      vehicleModel: "Tata Winger BLS Responder",
      plateNumber: "TS 10 UA 8820",
      crewCount: 2,
      equipment: "AED, Trauma Splint Kit, Pulse Oximeter, Stretcher",
      imageUrl: "/vehicles/ems-bls.svg",
      lat: 17.4241,
      lng: 78.5048,
    },
    {
      callsign: "108-ALS-GB4",
      type: "EMS",
      station: "Care Hospital ORR Post, Gachibowli",
      vehicleModel: "Force Traveller 3350 ALS ICU",
      plateNumber: "TG 07 UC 9108",
      crewCount: 3,
      equipment: "Transport Ventilator, Defibrillator, Burn Care Kit",
      imageUrl: "/vehicles/ems-als.svg",
      lat: 17.4265,
      lng: 78.3746,
    },

    // Fire Units (Telangana Fire, Disaster Response & Civil Defence)
    {
      callsign: "TG-FR-MDP1",
      type: "FIRE",
      station: "Madhapur Fire & Rescue Station",
      vehicleModel: "Ashok Leyland 4500L Water Tender",
      plateNumber: "TG 07 FA 0101",
      crewCount: 6,
      equipment: "4500L Tank, High-Pressure Pump, Hydraulic Cutter",
      imageUrl: "/vehicles/fire-tender.svg",
      lat: 17.4483,
      lng: 78.3915,
    },
    {
      callsign: "TG-FR-JBH2",
      type: "FIRE",
      station: "Jubilee Hills Fire Outpost",
      vehicleModel: "Mahindra Bolero Rapid Intervention (RIV)",
      plateNumber: "TS 09 FA 0214",
      crewCount: 4,
      equipment: "Water Mist System, SCBA Breathing Sets, Thermal Cam",
      imageUrl: "/vehicles/fire-riv.svg",
      lat: 17.4239,
      lng: 78.4312,
    },
    {
      callsign: "TG-FR-SEC3",
      type: "FIRE",
      station: "Secunderabad Central Fire Station",
      vehicleModel: "Ashok Leyland Foam & Hazmat Tender",
      plateNumber: "TS 10 FA 0309",
      crewCount: 6,
      equipment: "3000L Water + 1000L AFFF Foam, Hazmat Suits",
      imageUrl: "/vehicles/fire-tender.svg",
      lat: 17.4416,
      lng: 78.4872,
    },

    // Police Units (Hyderabad, Cyberabad & Rachakonda Commissionerates)
    {
      callsign: "CYB-INT-01",
      type: "POLICE",
      station: "Gachibowli PS (Cyberabad)",
      vehicleModel: "Toyota Innova Crysta Highway Interceptor",
      plateNumber: "TG 07 PA 1121",
      crewCount: 4,
      equipment: "ANPR Roof Cam, Laser Speed Gun, First-Aid Trauma Bag",
      imageUrl: "/vehicles/police-interceptor.svg",
      lat: 17.4401,
      lng: 78.3489,
    },
    {
      callsign: "HYD-PCR-02",
      type: "POLICE",
      station: "Banjara Hills PS (West Zone)",
      vehicleModel: "Mahindra Bolero Neo Rakshak Patrol",
      plateNumber: "TS 09 PA 2408",
      crewCount: 4,
      equipment: "VHF Digital Radio, Spike Strip, Crowd Control Gear",
      imageUrl: "/vehicles/police-patrol.svg",
      lat: 17.4138,
      lng: 78.4485,
    },
    {
      callsign: "HYD-PCR-03",
      type: "POLICE",
      station: "Begumpet PS (North Zone)",
      vehicleModel: "Toyota Innova Crysta PCR",
      plateNumber: "TS 10 PA 3319",
      crewCount: 4,
      equipment: "Body-Worn Cams, Breathalyzer, Portable Barricades",
      imageUrl: "/vehicles/police-interceptor.svg",
      lat: 17.4447,
      lng: 78.4664,
    },
    {
      callsign: "CYB-PCR-04",
      type: "POLICE",
      station: "Kukatpally Housing Board PS",
      vehicleModel: "Mahindra Bolero Neo Blue Colts Support",
      plateNumber: "TG 08 PA 4712",
      crewCount: 4,
      equipment: "MDT Terminal, Searchlight, Rescue Rope Kit",
      imageUrl: "/vehicles/police-patrol.svg",
      lat: 17.4948,
      lng: 78.3996,
    },
    {
      callsign: "HYD-PCR-05",
      type: "POLICE",
      station: "Charminar PS (South Zone)",
      vehicleModel: "Mahindra Bolero Neo Old City Patrol",
      plateNumber: "TS 12 PA 5510",
      crewCount: 4,
      equipment: "PA Loudhailer, Body Cams, Crowd Barrier Kit",
      imageUrl: "/vehicles/police-patrol.svg",
      lat: 17.3616,
      lng: 78.4747,
    },
  ];

  for (const unit of fleet) {
    await db
      .insert(units)
      .values(unit)
      .onConflictDoUpdate({
        target: units.callsign,
        set: {
          type: unit.type,
          station: unit.station,
          vehicleModel: unit.vehicleModel,
          plateNumber: unit.plateNumber,
          crewCount: unit.crewCount,
          equipment: unit.equipment,
          imageUrl: unit.imageUrl,
          lat: unit.lat,
          lng: unit.lng,
        },
      });
  }

  console.log("Realistic Hyderabad fleet synced!");
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
