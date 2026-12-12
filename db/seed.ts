import "dotenv/config";
import { eq } from "drizzle-orm";
import { db } from "./index.js";
import { stations, units } from "./schema.js";

async function seed() {
  console.log("Seeding 33 Greater Hyderabad offices & 52 vehicles...");

  const legacyCallsigns = [
    "MED-101", "MED-102", "MED-103", "MED-104",
    "FIRE-01", "FIRE-02", "FIRE-03",
    "HYD-PD1", "HYD-PD2", "HYD-PD3", "HYD-PD4", "HYD-PD5",
  ];
  for (const old of legacyCallsigns) {
    await db.delete(units).where(eq(units.callsign, old));
  }

  const officeList = [
    // 11 Hospitals & Trauma Centers
    { name: "Apollo Trauma Hub, Jubilee Hills", department: "HOSPITAL", lat: 17.4156, lng: 78.4126 },
    { name: "NIMS Emergency Wing, Punjagutta", department: "HOSPITAL", lat: 17.4216, lng: 78.4521 },
    { name: "Gandhi Hospital Casualty, Secunderabad", department: "HOSPITAL", lat: 17.4241, lng: 78.5048 },
    { name: "Osmania General Casualty, Afzal Gunj", department: "HOSPITAL", lat: 17.3753, lng: 78.4744 },
    { name: "Apollo Hyderguda Emergency, Himayatnagar", department: "HOSPITAL", lat: 17.4008, lng: 78.4812 },
    { name: "Care Hospital ORR Post, Gachibowli", department: "HOSPITAL", lat: 17.4265, lng: 78.3746 },
    { name: "KIMS Trauma Center, Kondapur", department: "HOSPITAL", lat: 17.4658, lng: 78.3672 },
    { name: "Continental Emergency Hub, Financial District", department: "HOSPITAL", lat: 17.4178, lng: 78.3395 },
    { name: "Uppal Trauma & Emergency Hub", department: "HOSPITAL", lat: 17.4018, lng: 78.5602 },
    { name: "Kamineni Hospitals, LB Nagar", department: "HOSPITAL", lat: 17.3508, lng: 78.5514 },
    { name: "Russh Emergency Center, Kompally", department: "HOSPITAL", lat: 17.5162, lng: 78.4815 },

    // 10 Fire & Disaster Response Stations
    { name: "Madhapur Fire & Rescue Station", department: "FIRE_DEPT", lat: 17.4483, lng: 78.3915 },
    { name: "Jubilee Hills Fire Outpost", department: "FIRE_DEPT", lat: 17.4239, lng: 78.4312 },
    { name: "Secunderabad Central Fire Station", department: "FIRE_DEPT", lat: 17.4416, lng: 78.4872 },
    { name: "Gowliguda & Koti Central Fire Station", department: "FIRE_DEPT", lat: 17.3812, lng: 78.4828 },
    { name: "Assembly & Khairatabad Fire Outpost", department: "FIRE_DEPT", lat: 17.4045, lng: 78.4692 },
    { name: "Financial District & Nanakramguda Fire Stn", department: "FIRE_DEPT", lat: 17.4142, lng: 78.3448 },
    { name: "Kukatpally & Miyapur Fire Station", department: "FIRE_DEPT", lat: 17.4882, lng: 78.3752 },
    { name: "Moula Ali & Tarnaka Fire Station", department: "FIRE_DEPT", lat: 17.4455, lng: 78.5458 },
    { name: "Nacharam & Cherlapally Fire Station", department: "FIRE_DEPT", lat: 17.4348, lng: 78.5635 },
    { name: "LB Nagar Fire & Rescue Station", department: "FIRE_DEPT", lat: 17.3457, lng: 78.5522 },

    // 12 Police Stations (Hyderabad, Cyberabad & Rachakonda)
    { name: "Gachibowli PS (Cyberabad)", department: "POLICE_STATION", lat: 17.4401, lng: 78.3489 },
    { name: "Miyapur PS (Cyberabad)", department: "POLICE_STATION", lat: 17.4958, lng: 78.3565 },
    { name: "Banjara Hills PS (West Zone)", department: "POLICE_STATION", lat: 17.4138, lng: 78.4485 },
    { name: "Narayanguda & Himayatnagar PS (Central)", department: "POLICE_STATION", lat: 17.3965, lng: 78.4882 },
    { name: "Abids & Sultan Bazar PS (Central)", department: "POLICE_STATION", lat: 17.3885, lng: 78.4785 },
    { name: "Begumpet PS (North Zone)", department: "POLICE_STATION", lat: 17.4447, lng: 78.4664 },
    { name: "Bowenpally PS (North Zone)", department: "POLICE_STATION", lat: 17.4695, lng: 78.4768 },
    { name: "Kukatpally Housing Board PS", department: "POLICE_STATION", lat: 17.4948, lng: 78.3996 },
    { name: "Mehdipatnam & Asif Nagar PS", department: "POLICE_STATION", lat: 17.3935, lng: 78.4418 },
    { name: "Charminar & Chandrayangutta PS", department: "POLICE_STATION", lat: 17.3415, lng: 78.4755 },
    { name: "Kushaiguda & Cherlapally PS", department: "POLICE_STATION", lat: 17.4628, lng: 78.6032 },
    { name: "Uppal & LB Nagar Ring PS (Rachakonda)", department: "POLICE_STATION", lat: 17.3815, lng: 78.5542 },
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
    // Hospital EMS Units (17 vehicles)
    { callsign: "108-ALS-JH1", type: "EMS", station: "Apollo Trauma Hub, Jubilee Hills", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TG 09 UA 1081", crewCount: 3, equipment: "ICU Ventilator, Biphasic Defibrillator", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-BLS-JH2", type: "EMS", station: "Apollo Trauma Hub, Jubilee Hills", vehicleModel: "Tata Winger BLS", plateNumber: "TG 09 UA 1082", crewCount: 2, equipment: "AED, Trauma Splint Kit, Oxygen", imageUrl: "/vehicles/ems-bls.svg" },
    { callsign: "108-ALS-PJ1", type: "EMS", station: "NIMS Emergency Wing, Punjagutta", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TS 09 UB 4412", crewCount: 3, equipment: "Portable ECG, Spinal Board, Oxygen", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-BLS-PJ2", type: "EMS", station: "NIMS Emergency Wing, Punjagutta", vehicleModel: "Tata Winger BLS", plateNumber: "TS 09 UB 4415", crewCount: 2, equipment: "AED, Stretcher, Pulse Oximeter", imageUrl: "/vehicles/ems-bls.svg" },
    { callsign: "108-BLS-SC1", type: "EMS", station: "Gandhi Hospital Casualty, Secunderabad", vehicleModel: "Tata Winger BLS", plateNumber: "TS 10 UA 8820", crewCount: 2, equipment: "AED, Trauma Kit, Stretcher", imageUrl: "/vehicles/ems-bls.svg" },
    { callsign: "108-ALS-SC2", type: "EMS", station: "Gandhi Hospital Casualty, Secunderabad", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TS 10 UA 8824", crewCount: 3, equipment: "Ventilator, Defibrillator, Syringe Pump", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-ALS-OG1", type: "EMS", station: "Osmania General Casualty, Afzal Gunj", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TS 12 UA 2201", crewCount: 3, equipment: "Trauma Resuscitation Kit, Ventilator", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-BLS-OG2", type: "EMS", station: "Osmania General Casualty, Afzal Gunj", vehicleModel: "Tata Winger BLS", plateNumber: "TS 12 UA 2204", crewCount: 2, equipment: "AED, Burn Dressing, Oxygen", imageUrl: "/vehicles/ems-bls.svg" },
    { callsign: "108-ALS-HM1", type: "EMS", station: "Apollo Hyderguda Emergency, Himayatnagar", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TS 09 UC 5108", crewCount: 3, equipment: "Cardiac Monitor, Defibrillator, Oxygen", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-ALS-GB1", type: "EMS", station: "Care Hospital ORR Post, Gachibowli", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TG 07 UC 9108", crewCount: 3, equipment: "Transport Ventilator, Burn Care Kit", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-ALS-KD1", type: "EMS", station: "KIMS Trauma Center, Kondapur", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TG 07 UD 3401", crewCount: 3, equipment: "Neuro-Trauma Kit, Portable Ventilator", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-BLS-KD2", type: "EMS", station: "KIMS Trauma Center, Kondapur", vehicleModel: "Tata Winger BLS", plateNumber: "TG 07 UD 3405", crewCount: 2, equipment: "AED, Spine Immobilizer, Stretcher", imageUrl: "/vehicles/ems-bls.svg" },
    { callsign: "108-ALS-FD1", type: "EMS", station: "Continental Emergency Hub, Financial District", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TG 07 UE 7810", crewCount: 3, equipment: "ORR Highway Trauma Unit, Defibrillator", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-ALS-UP1", type: "EMS", station: "Uppal Trauma & Emergency Hub", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TG 08 UB 3108", crewCount: 3, equipment: "ICU Ventilator, Defibrillator, Trauma Kit", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-BLS-UP2", type: "EMS", station: "Uppal Trauma & Emergency Hub", vehicleModel: "Tata Winger BLS", plateNumber: "TG 08 UB 3109", crewCount: 2, equipment: "AED, Oxygen Cylinder, Folding Stretcher", imageUrl: "/vehicles/ems-bls.svg" },
    { callsign: "108-ALS-LB1", type: "EMS", station: "Kamineni Hospitals, LB Nagar", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TS 11 UA 7701", crewCount: 3, equipment: "Cardiac Monitor, Ventilator, Infusion Pump", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-BLS-KM1", type: "EMS", station: "Russh Emergency Center, Kompally", vehicleModel: "Tata Winger BLS", plateNumber: "TG 08 UC 6204", crewCount: 2, equipment: "AED, Spinal Board, First-Aid Trauma Pack", imageUrl: "/vehicles/ems-bls.svg" },

    // Fire Station Units (16 vehicles)
    { callsign: "TG-FR-MDP1", type: "FIRE", station: "Madhapur Fire & Rescue Station", vehicleModel: "Ashok Leyland 4500L Tender", plateNumber: "TG 07 FA 0101", crewCount: 6, equipment: "4500L Tank, High-Pressure Pump, Cutter", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-MDP2", type: "FIRE", station: "Madhapur Fire & Rescue Station", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TG 07 FA 0104", crewCount: 4, equipment: "Water Mist, SCBA Sets, Thermal Cam", imageUrl: "/vehicles/fire-riv.svg" },
    { callsign: "TG-FR-JBH1", type: "FIRE", station: "Jubilee Hills Fire Outpost", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TS 09 FA 0214", crewCount: 4, equipment: "Water Mist System, SCBA Breathing Sets", imageUrl: "/vehicles/fire-riv.svg" },
    { callsign: "TG-FR-SEC1", type: "FIRE", station: "Secunderabad Central Fire Station", vehicleModel: "Ashok Leyland Foam Tender", plateNumber: "TS 10 FA 0309", crewCount: 6, equipment: "3000L Water + 1000L Foam, Hazmat Suits", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-SEC2", type: "FIRE", station: "Secunderabad Central Fire Station", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TS 10 FA 0312", crewCount: 4, equipment: "Hydraulic Spreader, Thermal Imager", imageUrl: "/vehicles/fire-riv.svg" },
    { callsign: "TG-FR-GWL1", type: "FIRE", station: "Gowliguda & Koti Central Fire Station", vehicleModel: "Ashok Leyland Bronto Aerial", plateNumber: "TS 12 FA 0601", crewCount: 6, equipment: "32m Aerial Ladder, 4500L Tank, Cutters", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-GWL2", type: "FIRE", station: "Gowliguda & Koti Central Fire Station", vehicleModel: "Mahindra Bolero Narrow-Lane RIV", plateNumber: "TS 12 FA 0604", crewCount: 4, equipment: "High-Pressure Mist, Old-City Hose Reel", imageUrl: "/vehicles/fire-riv.svg" },
    { callsign: "TG-FR-KHB1", type: "FIRE", station: "Assembly & Khairatabad Fire Outpost", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TS 09 FA 0702", crewCount: 4, equipment: "CO2 Extinguishers, SCBA, Rescue Saw", imageUrl: "/vehicles/fire-riv.svg" },
    { callsign: "TG-FR-FND1", type: "FIRE", station: "Financial District & Nanakramguda Fire Stn", vehicleModel: "Ashok Leyland High-Rise Tender", plateNumber: "TG 07 FA 0801", crewCount: 6, equipment: "High-Rise Booster Pump, 5000L Tank", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-KPH1", type: "FIRE", station: "Kukatpally & Miyapur Fire Station", vehicleModel: "Ashok Leyland 4500L Tender", plateNumber: "TG 08 FA 0901", crewCount: 6, equipment: "4500L Tank, Hydraulic Combi-Tool", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-KPH2", type: "FIRE", station: "Kukatpally & Miyapur Fire Station", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TG 08 FA 0903", crewCount: 4, equipment: "Water Mist, Thermal Imaging Camera", imageUrl: "/vehicles/fire-riv.svg" },
    { callsign: "TG-FR-TRN1", type: "FIRE", station: "Moula Ali & Tarnaka Fire Station", vehicleModel: "Ashok Leyland 4500L Tender", plateNumber: "TG 08 FA 1002", crewCount: 6, equipment: "4500L Water, Foam Inductor, Ladders", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-NCH1", type: "FIRE", station: "Nacharam & Cherlapally Fire Station", vehicleModel: "Ashok Leyland Industrial Foam Tender", plateNumber: "TG 08 FA 0401", crewCount: 6, equipment: "4000L Foam/Water, Chemical Hazmat Gear", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-NCH2", type: "FIRE", station: "Nacharam & Cherlapally Fire Station", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TG 08 FA 0405", crewCount: 4, equipment: "Water Mist Cannon, Breathing Apparatus", imageUrl: "/vehicles/fire-riv.svg" },
    { callsign: "TG-FR-LBN1", type: "FIRE", station: "LB Nagar Fire & Rescue Station", vehicleModel: "Ashok Leyland 4500L Tender", plateNumber: "TS 11 FA 0510", crewCount: 6, equipment: "4500L Tank, Extension Ladder, Rescue Saw", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-LBN2", type: "FIRE", station: "LB Nagar Fire & Rescue Station", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TS 11 FA 0514", crewCount: 4, equipment: "Highway Extrication Kit, Foam Pack", imageUrl: "/vehicles/fire-riv.svg" },

    // Police Station Units (19 vehicles)
    { callsign: "CYB-INT-01", type: "POLICE", station: "Gachibowli PS (Cyberabad)", vehicleModel: "Toyota Innova Interceptor", plateNumber: "TG 07 PA 1121", crewCount: 4, equipment: "ANPR Cam, Laser Speed Gun, Trauma Bag", imageUrl: "/vehicles/police-interceptor.svg" },
    { callsign: "CYB-PCR-02", type: "POLICE", station: "Gachibowli PS (Cyberabad)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TG 07 PA 1125", crewCount: 4, equipment: "VHF Radio, Spike Strip, Barricades", imageUrl: "/vehicles/police-patrol.svg" },
    { callsign: "CYB-PCR-03", type: "POLICE", station: "Miyapur PS (Cyberabad)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TG 08 PA 1402", crewCount: 4, equipment: "NH-65 Highway Patrol Kit, Body Cams", imageUrl: "/vehicles/police-patrol.svg" },
    { callsign: "HYD-PCR-04", type: "POLICE", station: "Banjara Hills PS (West Zone)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TS 09 PA 2408", crewCount: 4, equipment: "VHF Digital Radio, Crowd Control Gear", imageUrl: "/vehicles/police-patrol.svg" },
    { callsign: "HYD-INT-05", type: "POLICE", station: "Banjara Hills PS (West Zone)", vehicleModel: "Toyota Innova Interceptor", plateNumber: "TS 09 PA 2411", crewCount: 3, equipment: "Body Cams, Breathalyzer, First-Aid", imageUrl: "/vehicles/police-interceptor.svg" },
    { callsign: "HYD-PCR-06", type: "POLICE", station: "Narayanguda & Himayatnagar PS (Central)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TS 09 PA 2810", crewCount: 4, equipment: "Central Zone PCR, PA System, Barricades", imageUrl: "/vehicles/police-patrol.svg" },
    { callsign: "HYD-INT-07", type: "POLICE", station: "Narayanguda & Himayatnagar PS (Central)", vehicleModel: "Toyota Innova Tactical PCR", plateNumber: "TS 09 PA 2814", crewCount: 4, equipment: "Tactical Response Gear, Body Cams", imageUrl: "/vehicles/police-interceptor.svg" },
    { callsign: "HYD-PCR-08", type: "POLICE", station: "Abids & Sultan Bazar PS (Central)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TS 12 PA 3102", crewCount: 4, equipment: "Commercial Beat Kit, VHF Radio, Med Bag", imageUrl: "/vehicles/police-patrol.svg" },
    { callsign: "HYD-INT-09", type: "POLICE", station: "Begumpet PS (North Zone)", vehicleModel: "Toyota Innova PCR", plateNumber: "TS 10 PA 3319", crewCount: 4, equipment: "Body-Worn Cams, Breathalyzer, Cones", imageUrl: "/vehicles/police-interceptor.svg" },
    { callsign: "HYD-PCR-10", type: "POLICE", station: "Bowenpally PS (North Zone)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TS 10 PA 3904", crewCount: 4, equipment: "NH-44 Patrol Kit, Searchlight, Spike Strip", imageUrl: "/vehicles/police-patrol.svg" },
    { callsign: "CYB-PCR-11", type: "POLICE", station: "Kukatpally Housing Board PS", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TG 08 PA 4712", crewCount: 4, equipment: "MDT Terminal, Searchlight, Rescue Rope", imageUrl: "/vehicles/police-patrol.svg" },
    { callsign: "HYD-PCR-12", type: "POLICE", station: "Mehdipatnam & Asif Nagar PS", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TS 12 PA 4901", crewCount: 4, equipment: "PVNR Expressway Ramp Kit, Body Cams", imageUrl: "/vehicles/police-patrol.svg" },
    { callsign: "HYD-INT-13", type: "POLICE", station: "Mehdipatnam & Asif Nagar PS", vehicleModel: "Toyota Innova Interceptor", plateNumber: "TS 12 PA 4905", crewCount: 3, equipment: "ANPR Cam, Traffic Diversion Cones", imageUrl: "/vehicles/police-interceptor.svg" },
    { callsign: "HYD-PCR-14", type: "POLICE", station: "Charminar & Chandrayangutta PS", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TS 12 PA 5510", crewCount: 4, equipment: "PA Loudhailer, Body Cams, Crowd Kit", imageUrl: "/vehicles/police-patrol.svg" },
    { callsign: "HYD-PCR-15", type: "POLICE", station: "Charminar & Chandrayangutta PS", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TS 12 PA 5518", crewCount: 4, equipment: "South Zone Quick Reaction Kit, Radio", imageUrl: "/vehicles/police-patrol.svg" },
    { callsign: "RCK-INT-16", type: "POLICE", station: "Kushaiguda & Cherlapally PS", vehicleModel: "Toyota Innova Tactical Interceptor", plateNumber: "TG 08 PA 6102", crewCount: 4, equipment: "Tactical Response Kit, VHF Radio, Med Pack", imageUrl: "/vehicles/police-interceptor.svg" },
    { callsign: "RCK-PCR-17", type: "POLICE", station: "Kushaiguda & Cherlapally PS", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TG 08 PA 6105", crewCount: 4, equipment: "Perimeter Barricades, Searchlight, Body Cams", imageUrl: "/vehicles/police-patrol.svg" },
    { callsign: "RCK-PCR-18", type: "POLICE", station: "Uppal & LB Nagar Ring PS (Rachakonda)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TG 08 PA 7210", crewCount: 4, equipment: "VHF Radio, Breathalyzer, Traffic Cones", imageUrl: "/vehicles/police-patrol.svg" },
    { callsign: "RCK-INT-19", type: "POLICE", station: "Uppal & LB Nagar Ring PS (Rachakonda)", vehicleModel: "Toyota Innova Highway Interceptor", plateNumber: "TS 11 PA 8304", crewCount: 4, equipment: "ANPR Roof Cam, Spike Strip, First-Aid Kit", imageUrl: "/vehicles/police-interceptor.svg" },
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

  console.log("33 Greater Hyderabad offices & 52 vehicles synced!");
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
