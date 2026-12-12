import type { VercelRequest, VercelResponse } from "@vercel/node";
import { GoogleGenAI, HarmBlockThreshold, HarmCategory, Type } from "@google/genai";
import { desc, ne } from "drizzle-orm";
import { db } from "../db/index.js";
import { incidentLogs, incidents } from "../db/schema.js";

type ServiceType = "EMS" | "FIRE" | "POLICE";

interface TriageResult {
  title: string;
  priority: "CRITICAL" | "HIGH" | "LOW";
  requiredTypes: ServiceType[];
  summary: string;
}

interface SimulatedScenario extends TriageResult {
  address: string;
  lat: number;
  lng: number;
}

const SAFETY_SETTINGS = [
  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
];

const FALLBACK_SCENARIOS: SimulatedScenario[] = [
  {
    title: "Chemical Drum Leak at Industrial Shed",
    priority: "CRITICAL",
    requiredTypes: ["FIRE", "EMS", "POLICE"],
    summary: "Pungent ammonia fumes leaking from a warehouse in Cherlapally IDA; 4 workers experiencing breathing distress.",
    address: "Phase II, IDA Cherlapally, Hyderabad",
    lat: 17.4662,
    lng: 78.6075,
  },
  {
    title: "Multi-Car Pileup & Fuel Spill on ORR",
    priority: "CRITICAL",
    requiredTypes: ["EMS", "FIRE", "POLICE"],
    summary: "Four vehicles collided near Gachibowli ORR Exit 19; two drivers trapped and petrol leaking across lanes.",
    address: "Outer Ring Road Exit 19, Gachibowli",
    lat: 17.4368,
    lng: 78.3442,
  },
  {
    title: "Commercial Kitchen Fire in Crowded Complex",
    priority: "CRITICAL",
    requiredTypes: ["FIRE", "EMS", "POLICE"],
    summary: "LPG cylinder flash fire on the 2nd floor of a restaurant near Secunderabad Station; heavy smoke and burn injuries.",
    address: "Station Road, Secunderabad",
    lat: 17.4344,
    lng: 78.5013,
  },
  {
    title: "Armed Robbery & Assault at Jewellery Store",
    priority: "CRITICAL",
    requiredTypes: ["POLICE", "EMS"],
    summary: "Three armed suspects fled on motorcycles after assaulting a security guard near Abids main junction.",
    address: "Abids Main Road, Hyderabad",
    lat: 17.3914,
    lng: 78.4765,
  },
  {
    title: "Metro Pillar Scaffolding Collapse",
    priority: "CRITICAL",
    requiredTypes: ["EMS", "FIRE", "POLICE"],
    summary: "Steel shuttering collapsed onto two autos near Uppal X Roads; rescue cutters and ambulances needed urgently.",
    address: "Uppal Ring Road Junction, Hyderabad",
    lat: 17.4022,
    lng: 78.5601,
  },
  {
    title: "High-Voltage Transformer Explosion",
    priority: "HIGH",
    requiredTypes: ["FIRE", "POLICE"],
    summary: "11kV TSSPDCL transformer burst into flames beside parked two-wheelers near KPHB Phase 3.",
    address: "KPHB Phase 3 Main Road, Kukatpally",
    lat: 17.4895,
    lng: 78.3932,
  },
  {
    title: "Cardiac Arrest Inside IT Park Food Court",
    priority: "CRITICAL",
    requiredTypes: ["EMS"],
    summary: "48-year-old employee collapsed and is unresponsive at Mindspace cafeteria; security performing CPR.",
    address: "Raheja Mindspace, HITEC City",
    lat: 17.4426,
    lng: 78.3818,
  },
  {
    title: "RTC Bus & Tipper Collision on Highway",
    priority: "CRITICAL",
    requiredTypes: ["EMS", "POLICE"],
    summary: "Head-on collision near LB Nagar Flyover; 9 passengers with lacerations and fractures, highway blocked.",
    address: "LB Nagar Cross Roads, Vijayawada Hwy",
    lat: 17.3489,
    lng: 78.5504,
  },
  {
    title: "Warehouse Fire & Toxic Smoke Plume",
    priority: "CRITICAL",
    requiredTypes: ["FIRE", "POLICE"],
    summary: "Packaging material godown ablaze in Nacharam Industrial Area; flames spreading toward adjacent units.",
    address: "Nacharam Industrial Area, Hyderabad",
    lat: 17.4315,
    lng: 78.5548,
  },
  {
    title: "Hit-and-Run Pedestrian Trauma",
    priority: "CRITICAL",
    requiredTypes: ["EMS", "POLICE"],
    summary: "Speeding SUV struck two pedestrians near Banjara Hills Road No. 12 and fled toward Mehdipatnam.",
    address: "Road No. 12, Banjara Hills",
    lat: 17.4119,
    lng: 78.4388,
  },
  {
    title: "Boat Engine Fire & Water Rescue",
    priority: "CRITICAL",
    requiredTypes: ["FIRE", "EMS", "POLICE"],
    summary: "Tour boat engine caught fire 200m off Tank Bund promenade; passengers wearing life jackets awaiting rescue.",
    address: "Tank Bund Road, Hussain Sagar",
    lat: 17.4239,
    lng: 78.4738,
  },
  {
    title: "Late-Night Street Brawl & Mob Gathering",
    priority: "HIGH",
    requiredTypes: ["POLICE", "EMS"],
    summary: "Large altercation outside a commercial plaza in Jubilee Hills; two individuals with head injuries.",
    address: "Road No. 36, Jubilee Hills",
    lat: 17.4311,
    lng: 78.4071,
  },
];

function normalizeServices(services: unknown, fallback: ServiceType[] = ["POLICE"]): ServiceType[] {
  const valid: ServiceType[] = ["EMS", "FIRE", "POLICE"];
  if (!Array.isArray(services)) return fallback;
  const unique = Array.from(
    new Set(services.filter((s): s is ServiceType => valid.includes(s as ServiceType)))
  );
  return unique.length > 0 ? unique : fallback;
}

function fallbackTriage(transcript: string): TriageResult {
  const lower = transcript.toLowerCase();
  const services = new Set<ServiceType>();

  const hasCrimeOrViolence =
    /murder|gun|shoot|shot|killed|dead|stab|knife|hostage|terror|robbery|assault|fight|brawl/.test(lower);
  const hasFireOrHazmat =
    /fire|smoke|blast|explosion|burn|gas|leak|chemical|spark|transformer|fuel/.test(lower);
  const hasMedicalOrCrash =
    /crash|accident|collision|pileup|injured|injuries|bleeding|unconscious|medical|heart|cardiac|collapsed|trapped|casualt/.test(lower);

  if (hasFireOrHazmat) services.add("FIRE");
  if (hasMedicalOrCrash || hasCrimeOrViolence) services.add("EMS");
  if (hasCrimeOrViolence || hasFireOrHazmat || /traffic|highway|flyover|road|robbery/.test(lower)) {
    services.add("POLICE");
  }

  if (services.size === 0) {
    services.add("POLICE");
  }

  const isCritical = hasCrimeOrViolence || hasFireOrHazmat || hasMedicalOrCrash;

  let title = "Public Safety / Traffic Disturbance";
  if (hasCrimeOrViolence) title = "Active Violence / Armed Threat Alert";
  else if (hasFireOrHazmat && hasMedicalOrCrash) title = "Fire & Mass Casualty Response";
  else if (hasFireOrHazmat) title = "Reported Structure / Hazmat Fire";
  else if (hasMedicalOrCrash) title = "Medical / Trauma Emergency";

  return {
    title,
    priority: isCritical ? "CRITICAL" : "HIGH",
    requiredTypes: Array.from(services),
    summary: transcript,
  };
}

async function generateSimulatedScenario(recentTitles: string[]): Promise<SimulatedScenario> {
  const pickFallback = () => {
    const unused = FALLBACK_SCENARIOS.filter((s) => !recentTitles.includes(s.title));
    const pool = unused.length > 0 ? unused : FALLBACK_SCENARIOS;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return {
      ...chosen,
      lat: Number((chosen.lat + (Math.random() - 0.5) * 0.006).toFixed(5)),
      lng: Number((chosen.lng + (Math.random() - 0.5) * 0.006).toFixed(5)),
    };
  };

  if (!process.env.GEMINI_API_KEY) {
    return pickFallback();
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Generate ONE unique, realistic 112 emergency dispatch call anywhere across Greater Hyderabad, India (vary across East, West, North, South, and Central Hyderabad: e.g. Uppal, Cherlapally, LB Nagar, Secunderabad, Kompally, HITEC City, Gachibowli, Charminar, Banjara Hills, Kukatpally, Begumpet, Shamshabad ORR).
Vary the emergency type (industrial accident, multi-vehicle crash, structure/electrical fire, medical cardiac/trauma, armed crime, hazmat leak, structural collapse, water rescue).
Avoid repeating these recent headlines: ${recentTitles.join(" | ") || "None"}.
Include ALL emergency services needed (e.g. ["POLICE", "EMS"] for shootings/assaults/crashes with injuries, ["FIRE", "EMS", "POLICE"] for major fires/collapses).`,
      config: {
        temperature: 1.1,
        safetySettings: SAFETY_SETTINGS,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "4-6 word tactical CAD headline" },
            priority: { type: Type.STRING, enum: ["CRITICAL", "HIGH", "LOW"] },
            requiredTypes: {
              type: Type.ARRAY,
              items: { type: Type.STRING, enum: ["EMS", "FIRE", "POLICE"] },
              description: "1 to 3 emergency services required for this incident",
            },
            summary: { type: Type.STRING, description: "2-sentence realistic 112 caller/dispatcher report with casualty or hazard specifics" },
            address: { type: Type.STRING, description: "Specific landmark & neighborhood in Hyderabad" },
            lat: { type: Type.NUMBER, description: "Accurate latitude in Hyderabad between 17.32 and 17.53" },
            lng: { type: Type.NUMBER, description: "Accurate longitude in Hyderabad between 78.33 and 78.62" },
          },
          required: ["title", "priority", "requiredTypes", "summary", "address", "lat", "lng"],
        },
      },
    });

    if (!response.text) return pickFallback();
    const parsed = JSON.parse(response.text) as SimulatedScenario;

    // Clamp coordinates inside Greater Hyderabad map bounds
    const lat = Math.min(17.54, Math.max(17.31, Number(parsed.lat) || 17.4239));
    const lng = Math.min(78.63, Math.max(78.32, Number(parsed.lng) || 78.4485));

    return {
      title: parsed.title,
      priority: parsed.priority,
      requiredTypes: normalizeServices(parsed.requiredTypes),
      summary: parsed.summary,
      address: parsed.address,
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
    };
  } catch (err) {
    console.error("Gemini simulation fallback:", err);
    return pickFallback();
  }
}

async function triageWithGemini(transcript: string, address: string): Promise<TriageResult> {
  if (!process.env.GEMINI_API_KEY) {
    return fallbackTriage(transcript);
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `You are an emergency 112 CAD triage system in Hyderabad, India.
Classify this emergency call report objectively for first responders at "${address}":
"${transcript}"
Recommend ALL services required (e.g., if people are shot/injured or trapped in a fire, include both POLICE/FIRE and EMS).`,
      config: {
        safetySettings: SAFETY_SETTINGS,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "Concise 4-6 word tactical headline" },
            priority: {
              type: Type.STRING,
              enum: ["CRITICAL", "HIGH", "LOW"],
              description: "CRITICAL for life-threatening violence/shootings/homicide/fire/severe trauma",
            },
            requiredTypes: {
              type: Type.ARRAY,
              items: { type: Type.STRING, enum: ["EMS", "FIRE", "POLICE"] },
              description: "All emergency services needed (1 to 3 services)",
            },
            summary: { type: Type.STRING, description: "1-2 sentence dispatcher summary" },
          },
          required: ["title", "priority", "requiredTypes", "summary"],
        },
      },
    });

    if (!response.text) return fallbackTriage(transcript);
    const parsed = JSON.parse(response.text) as TriageResult;
    return {
      ...parsed,
      requiredTypes: normalizeServices(parsed.requiredTypes),
    };
  } catch (err) {
    console.error("Gemini triage fallback triggered:", err);
    return fallbackTriage(transcript);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { mode, transcript, address, lat, lng } = req.body ?? {};

    let finalTitle: string;
    let finalSummary: string;
    let finalPriority: "CRITICAL" | "HIGH" | "LOW";
    let finalServices: ServiceType[];
    let finalAddress: string;
    let finalLat: number;
    let finalLng: number;

    if (mode === "simulate") {
      const recent = await db
        .select({ title: incidents.title })
        .from(incidents)
        .where(ne(incidents.status, "RESOLVED"))
        .orderBy(desc(incidents.createdAt))
        .limit(8);

      const scenario = await generateSimulatedScenario(recent.map((r) => r.title));
      finalTitle = scenario.title;
      finalSummary = scenario.summary;
      finalPriority = scenario.priority;
      finalServices = scenario.requiredTypes;
      finalAddress = scenario.address;
      finalLat = scenario.lat;
      finalLng = scenario.lng;
    } else {
      if (!transcript || !address || typeof lat !== "number" || typeof lng !== "number") {
        return res.status(400).json({ error: "transcript, address, lat, and lng are required" });
      }
      const triage = await triageWithGemini(String(transcript), String(address));
      finalTitle = triage.title;
      finalSummary = triage.summary;
      finalPriority = triage.priority;
      finalServices = triage.requiredTypes;
      finalAddress = String(address);
      finalLat = lat;
      finalLng = lng;
    }

    const [created] = await db
      .insert(incidents)
      .values({
        title: finalTitle,
        description: finalSummary,
        priority: finalPriority,
        requiredType: finalServices[0],
        requiredTypes: finalServices.join(","),
        address: finalAddress,
        lat: finalLat,
        lng: finalLng,
      })
      .returning();

    await db.insert(incidentLogs).values({
      incidentId: created.id,
      message: `${mode === "simulate" ? "112 Sim" : "Manual Intake"} [${finalPriority} • ${finalServices.join(" + ")}]: ${finalTitle} at ${finalAddress}`,
    });

    return res.status(201).json({ incident: created });
  } catch (error) {
    console.error("Error creating incident:", error);
    return res.status(500).json({ error: "Failed to log emergency call" });
  }
}
