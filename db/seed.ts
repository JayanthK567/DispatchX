import "dotenv/config";
import { db } from "./index.js";
import { assignments, stations, units } from "./schema.js";

async function seed() {
  console.log("Resetting stations & seeding 22 major Greater Hyderabad dispatch hubs...");

  await db.delete(assignments);
  await db.delete(units);
  await db.delete(stations);

  const majorHubs = [
    // 7 Major Tertiary Trauma Hospitals (108 EMRI Hubs)
    { name: "Osmania General Hospital, Afzal Gunj", department: "HOSPITAL", lat: 17.3753, lng: 78.4744 },
    { name: "Gandhi Hospital, Secunderabad", department: "HOSPITAL", lat: 17.4245, lng: 78.5045 },
    { name: "NIMS Trauma Center, Punjagutta", department: "HOSPITAL", lat: 17.4216, lng: 78.4521 },
    { name: "Apollo Health City, Jubilee Hills", department: "HOSPITAL", lat: 17.4156, lng: 78.4126 },
    { name: "Continental Hospitals, Financial District", department: "HOSPITAL", lat: 17.4178, lng: 78.3395 },
    { name: "Government Area Hospital, Kondapur", department: "HOSPITAL", lat: 17.4665, lng: 78.3668 },
    { name: "Kamineni Hospitals, LB Nagar", department: "HOSPITAL", lat: 17.3508, lng: 78.5514 },

    // 7 Major Telangana Fire & Disaster Response Stations
    { name: "Gowliguda Central Fire Station", department: "FIRE_DEPT", lat: 17.3812, lng: 78.4828 },
    { name: "Secunderabad Fire Station, Rani Gunj", department: "FIRE_DEPT", lat: 17.4335, lng: 78.4912 },
    { name: "Madhapur Fire Station", department: "FIRE_DEPT", lat: 17.4483, lng: 78.3915 },
    { name: "Kukatpally Fire Station", department: "FIRE_DEPT", lat: 17.4882, lng: 78.3965 },
    { name: "Cherlapally Industrial Fire Station", department: "FIRE_DEPT", lat: 17.4585, lng: 78.5985 },
    { name: "LB Nagar Fire Station", department: "FIRE_DEPT", lat: 17.3457, lng: 78.5522 },
    { name: "Rajendranagar Fire Station", department: "FIRE_DEPT", lat: 17.3345, lng: 78.4285 },

    // 8 Major Zonal / Commissionerate Police Stations
    { name: "Gachibowli PS (Cyberabad)", department: "POLICE_STATION", lat: 17.4401, lng: 78.3489 },
    { name: "Kukatpally PS (Balanagar Zone)", department: "POLICE_STATION", lat: 17.4948, lng: 78.4045 },
    { name: "Alwal PS (Medchal Zone)", department: "POLICE_STATION", lat: 17.5015, lng: 78.5082 },
    { name: "Begumpet PS (North Zone)", department: "POLICE_STATION", lat: 17.4447, lng: 78.4664 },
    { name: "Banjara Hills PS (West Zone)", department: "POLICE_STATION", lat: 17.4138, lng: 78.4485 },
    { name: "Charminar PS (South Zone)", department: "POLICE_STATION", lat: 17.3616, lng: 78.4747 },
    { name: "Uppal PS (Malkajgiri Zone)", department: "POLICE_STATION", lat: 17.4058, lng: 78.5591 },
    { name: "LB Nagar PS (Rachakonda)", department: "POLICE_STATION", lat: 17.3525, lng: 78.5465 },
  ];

  const insertedStations = await db.insert(stations).values(majorHubs).returning();
  const stationMap = new Map(insertedStations.map((s) => [s.name, s]));

  const fleet = [
    // Hospital EMS Fleet (14 units — 2 per major hospital)
    { callsign: "108-ALS-OG1", type: "EMS", station: "Osmania General Hospital, Afzal Gunj", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TS 12 UA 2201", crewCount: 3, equipment: "Trauma Resuscitation Kit, Ventilator", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-BLS-OG2", type: "EMS", station: "Osmania General Hospital, Afzal Gunj", vehicleModel: "Tata Winger BLS", plateNumber: "TS 12 UA 2204", crewCount: 2, equipment: "AED, Burn Dressing, Oxygen", imageUrl: "/vehicles/ems-bls.svg" },

    { callsign: "108-ALS-SC1", type: "EMS", station: "Gandhi Hospital, Secunderabad", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TS 10 UA 8824", crewCount: 3, equipment: "Ventilator, Defibrillator, Syringe Pump", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-BLS-SC2", type: "EMS", station: "Gandhi Hospital, Secunderabad", vehicleModel: "Tata Winger BLS", plateNumber: "TS 10 UA 8820", crewCount: 2, equipment: "AED, Trauma Kit, Stretcher", imageUrl: "/vehicles/ems-bls.svg" },

    { callsign: "108-ALS-PJ1", type: "EMS", station: "NIMS Trauma Center, Punjagutta", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TS 09 UB 4412", crewCount: 3, equipment: "Portable ECG, Spinal Board, Oxygen", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-BLS-PJ2", type: "EMS", station: "NIMS Trauma Center, Punjagutta", vehicleModel: "Tata Winger BLS", plateNumber: "TS 09 UB 4415", crewCount: 2, equipment: "AED, Stretcher, Pulse Oximeter", imageUrl: "/vehicles/ems-bls.svg" },

    { callsign: "108-ALS-JH1", type: "EMS", station: "Apollo Health City, Jubilee Hills", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TG 09 UA 1081", crewCount: 3, equipment: "ICU Ventilator, Biphasic Defibrillator", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-BLS-JH2", type: "EMS", station: "Apollo Health City, Jubilee Hills", vehicleModel: "Tata Winger BLS", plateNumber: "TG 09 UA 1082", crewCount: 2, equipment: "AED, Trauma Splint Kit, Oxygen", imageUrl: "/vehicles/ems-bls.svg" },

    { callsign: "108-ALS-FD1", type: "EMS", station: "Continental Hospitals, Financial District", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TG 07 UE 7810", crewCount: 3, equipment: "ORR Highway Trauma Unit, Defibrillator", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-BLS-FD2", type: "EMS", station: "Continental Hospitals, Financial District", vehicleModel: "Tata Winger BLS", plateNumber: "TG 07 UE 7814", crewCount: 2, equipment: "AED, Burn Care Kit, Spine Board", imageUrl: "/vehicles/ems-bls.svg" },

    { callsign: "108-ALS-KD1", type: "EMS", station: "Government Area Hospital, Kondapur", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TG 07 UD 3401", crewCount: 3, equipment: "Neuro-Trauma Kit, Portable Ventilator", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-BLS-KD2", type: "EMS", station: "Government Area Hospital, Kondapur", vehicleModel: "Tata Winger BLS", plateNumber: "TG 07 UD 3405", crewCount: 2, equipment: "AED, Spine Immobilizer, Stretcher", imageUrl: "/vehicles/ems-bls.svg" },

    { callsign: "108-ALS-LB1", type: "EMS", station: "Kamineni Hospitals, LB Nagar", vehicleModel: "Force Traveller 3350 ALS", plateNumber: "TS 11 UA 7701", crewCount: 3, equipment: "Cardiac Monitor, Ventilator, Infusion Pump", imageUrl: "/vehicles/ems-als.svg" },
    { callsign: "108-BLS-LB2", type: "EMS", station: "Kamineni Hospitals, LB Nagar", vehicleModel: "Tata Winger BLS", plateNumber: "TS 11 UA 7705", crewCount: 2, equipment: "AED, Trauma Splint Kit, Stretcher", imageUrl: "/vehicles/ems-bls.svg" },

    // Fire Station Fleet (14 units — 2 per major fire station)
    { callsign: "TG-FR-GWL1", type: "FIRE", station: "Gowliguda Central Fire Station", vehicleModel: "Ashok Leyland Bronto Aerial", plateNumber: "TS 12 FA 0601", crewCount: 6, equipment: "32m Aerial Ladder, 4500L Tank, Cutters", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-GWL2", type: "FIRE", station: "Gowliguda Central Fire Station", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TS 12 FA 0604", crewCount: 4, equipment: "High-Pressure Mist, SCBA Sets", imageUrl: "/vehicles/fire-riv.svg" },

    { callsign: "TG-FR-SEC1", type: "FIRE", station: "Secunderabad Fire Station, Rani Gunj", vehicleModel: "Ashok Leyland Foam Tender", plateNumber: "TS 10 FA 0309", crewCount: 6, equipment: "3000L Water + 1000L Foam, Hazmat Suits", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-SEC2", type: "FIRE", station: "Secunderabad Fire Station, Rani Gunj", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TS 10 FA 0312", crewCount: 4, equipment: "Hydraulic Spreader, Thermal Imager", imageUrl: "/vehicles/fire-riv.svg" },

    { callsign: "TG-FR-MDP1", type: "FIRE", station: "Madhapur Fire Station", vehicleModel: "Ashok Leyland 4500L Tender", plateNumber: "TG 07 FA 0101", crewCount: 6, equipment: "4500L Tank, High-Pressure Pump, Cutter", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-MDP2", type: "FIRE", station: "Madhapur Fire Station", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TG 07 FA 0104", crewCount: 4, equipment: "Water Mist, SCBA Sets, Thermal Cam", imageUrl: "/vehicles/fire-riv.svg" },

    { callsign: "TG-FR-KPH1", type: "FIRE", station: "Kukatpally Fire Station", vehicleModel: "Ashok Leyland 4500L Tender", plateNumber: "TG 08 FA 0901", crewCount: 6, equipment: "4500L Tank, Hydraulic Combi-Tool", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-KPH2", type: "FIRE", station: "Kukatpally Fire Station", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TG 08 FA 0903", crewCount: 4, equipment: "Water Mist, Thermal Imaging Camera", imageUrl: "/vehicles/fire-riv.svg" },

    { callsign: "TG-FR-CHR1", type: "FIRE", station: "Cherlapally Industrial Fire Station", vehicleModel: "Ashok Leyland Chemical Foam Tender", plateNumber: "TG 08 FA 0401", crewCount: 6, equipment: "4000L AFFF Foam, Chemical Hazmat Gear", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-CHR2", type: "FIRE", station: "Cherlapally Industrial Fire Station", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TG 08 FA 0405", crewCount: 4, equipment: "Water Mist Cannon, Breathing Apparatus", imageUrl: "/vehicles/fire-riv.svg" },

    { callsign: "TG-FR-LBN1", type: "FIRE", station: "LB Nagar Fire Station", vehicleModel: "Ashok Leyland 4500L Tender", plateNumber: "TS 11 FA 0510", crewCount: 6, equipment: "4500L Tank, Extension Ladder, Rescue Saw", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-LBN2", type: "FIRE", station: "LB Nagar Fire Station", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TS 11 FA 0514", crewCount: 4, equipment: "Highway Extrication Kit, Foam Pack", imageUrl: "/vehicles/fire-riv.svg" },

    { callsign: "TG-FR-RJN1", type: "FIRE", station: "Rajendranagar Fire Station", vehicleModel: "Ashok Leyland 4500L Tender", plateNumber: "TS 11 FA 0811", crewCount: 6, equipment: "4500L Tank, ORR Crash Rescue Cutters", imageUrl: "/vehicles/fire-tender.svg" },
    { callsign: "TG-FR-RJN2", type: "FIRE", station: "Rajendranagar Fire Station", vehicleModel: "Mahindra Bolero RIV", plateNumber: "TS 11 FA 0815", crewCount: 4, equipment: "Water Mist System, SCBA Sets", imageUrl: "/vehicles/fire-riv.svg" },

    // Police Station Fleet (16 units — 2 per major police station)
    { callsign: "CYB-INT-01", type: "POLICE", station: "Gachibowli PS (Cyberabad)", vehicleModel: "Toyota Innova Interceptor", plateNumber: "TG 07 PA 1121", crewCount: 4, equipment: "ANPR Cam, Laser Speed Gun, Trauma Bag", imageUrl: "/vehicles/police-interceptor.svg" },
    { callsign: "CYB-PCR-02", type: "POLICE", station: "Gachibowli PS (Cyberabad)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TG 07 PA 1125", crewCount: 4, equipment: "VHF Radio, Spike Strip, Barricades", imageUrl: "/vehicles/police-patrol.svg" },

    { callsign: "CYB-INT-03", type: "POLICE", station: "Kukatpally PS (Balanagar Zone)", vehicleModel: "Toyota Innova Interceptor", plateNumber: "TG 08 PA 4710", crewCount: 4, equipment: "ANPR Cam, Breathalyzer, First-Aid Kit", imageUrl: "/vehicles/police-interceptor.svg" },
    { callsign: "CYB-PCR-04", type: "POLICE", station: "Kukatpally PS (Balanagar Zone)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TG 08 PA 4712", crewCount: 4, equipment: "MDT Terminal, Searchlight, Rescue Rope", imageUrl: "/vehicles/police-patrol.svg" },

    { callsign: "CYB-INT-05", type: "POLICE", station: "Alwal PS (Medchal Zone)", vehicleModel: "Toyota Innova Interceptor", plateNumber: "TG 08 PA 9101", crewCount: 4, equipment: "Highway Patrol Kit, Spike Strip, Radio", imageUrl: "/vehicles/police-interceptor.svg" },
    { callsign: "CYB-PCR-06", type: "POLICE", station: "Alwal PS (Medchal Zone)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TG 08 PA 9104", crewCount: 4, equipment: "MDT Terminal, Body Cams, Rescue Kit", imageUrl: "/vehicles/police-patrol.svg" },

    { callsign: "HYD-INT-07", type: "POLICE", station: "Begumpet PS (North Zone)", vehicleModel: "Toyota Innova PCR", plateNumber: "TS 10 PA 3319", crewCount: 4, equipment: "Body-Worn Cams, Breathalyzer, Cones", imageUrl: "/vehicles/police-interceptor.svg" },
    { callsign: "HYD-PCR-08", type: "POLICE", station: "Begumpet PS (North Zone)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TS 10 PA 3324", crewCount: 4, equipment: "VHF Digital Radio, Barricades, Med Bag", imageUrl: "/vehicles/police-patrol.svg" },

    { callsign: "HYD-INT-09", type: "POLICE", station: "Banjara Hills PS (West Zone)", vehicleModel: "Toyota Innova Interceptor", plateNumber: "TS 09 PA 2411", crewCount: 3, equipment: "Body Cams, Breathalyzer, First-Aid", imageUrl: "/vehicles/police-interceptor.svg" },
    { callsign: "HYD-PCR-10", type: "POLICE", station: "Banjara Hills PS (West Zone)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TS 09 PA 2408", crewCount: 4, equipment: "VHF Digital Radio, Crowd Control Gear", imageUrl: "/vehicles/police-patrol.svg" },

    { callsign: "HYD-PCR-11", type: "POLICE", station: "Charminar PS (South Zone)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TS 12 PA 5510", crewCount: 4, equipment: "PA Loudhailer, Body Cams, Crowd Kit", imageUrl: "/vehicles/police-patrol.svg" },
    { callsign: "HYD-PCR-12", type: "POLICE", station: "Charminar PS (South Zone)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TS 12 PA 5518", crewCount: 4, equipment: "South Zone Quick Reaction Kit, Radio", imageUrl: "/vehicles/police-patrol.svg" },

    { callsign: "RCK-INT-13", type: "POLICE", station: "Uppal PS (Malkajgiri Zone)", vehicleModel: "Toyota Innova Tactical Interceptor", plateNumber: "TG 08 PA 7204", crewCount: 4, equipment: "Tactical Response Kit, VHF Radio, Med Pack", imageUrl: "/vehicles/police-interceptor.svg" },
    { callsign: "RCK-PCR-14", type: "POLICE", station: "Uppal PS (Malkajgiri Zone)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TG 08 PA 7210", crewCount: 4, equipment: "Perimeter Barricades, Breathalyzer", imageUrl: "/vehicles/police-patrol.svg" },

    { callsign: "RCK-INT-15", type: "POLICE", station: "LB Nagar PS (Rachakonda)", vehicleModel: "Toyota Innova Highway Interceptor", plateNumber: "TS 11 PA 8304", crewCount: 4, equipment: "ANPR Roof Cam, Spike Strip, First-Aid Kit", imageUrl: "/vehicles/police-interceptor.svg" },
    { callsign: "RCK-PCR-16", type: "POLICE", station: "LB Nagar PS (Rachakonda)", vehicleModel: "Mahindra Bolero Rakshak", plateNumber: "TS 11 PA 8309", crewCount: 4, equipment: "Highway Diversion Cones, Body Cams", imageUrl: "/vehicles/police-patrol.svg" },
  ];

  await db.insert(units).values(
    fleet.map((u) => {
      const st = stationMap.get(u.station)!;
      return {
        ...u,
        stationId: st.id,
        lat: st.lat,
        lng: st.lng,
      };
    })
  );

  console.log("22 major Hyderabad dispatch hubs & 44 vehicles synced!");
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
