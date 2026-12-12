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
  recommendation: string;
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

const HYDERABAD_SIM_SEEDS = [
  { area: "Himayatnagar Main Road, Central Hyderabad", lat: 17.4024, lng: 78.4835 },
  { area: "Koti Women's College Junction", lat: 17.3851, lng: 78.4867 },
  { area: "Kondapur Botanical Garden Road", lat: 17.4589, lng: 78.3634 },
  { area: "Financial District Wipro Circle, Nanakramguda", lat: 17.4192, lng: 78.3425 },
  { area: "Tarnaka Cross Roads, Osmania University", lat: 17.4281, lng: 78.5324 },
  { area: "Bowenpally X Roads, Secunderabad", lat: 17.4682, lng: 78.4765 },
  { area: "Mehdipatnam Rythu Bazar Junction", lat: 17.3952, lng: 78.4402 },
  { area: "Miyapur Metro Terminal, NH-65", lat: 17.4968, lng: 78.3548 },
  { area: "Abids GPO Circle, Hyderabad", lat: 17.3914, lng: 78.4765 },
  { area: "Uppal Stadium Ring Road", lat: 17.4052, lng: 78.5546 },
];

function normalizeServices(services: unknown, fallback: ServiceType[] = ["POLICE"]): ServiceType[] {
  const valid: ServiceType[] = ["EMS", "FIRE", "POLICE"];
  if (!Array.isArray(services)) return fallback;
  const unique = Array.from(
    new Set(services.filter((s): s is ServiceType => valid.includes(s as ServiceType)))
  );
  return unique.length > 0 ? unique : fallback;
}

function dynamicFallbackTriage(transcript: string, address: string): TriageResult {
  const clean = transcript.trim().replace(/\s+/g, " ");
  const lower = clean.toLowerCase();
  const shortLocation = address.split(",")[0].trim();

  // 1. False / Prank / No-Emergency Calls
  if (
    /fake call|prank|nothing happened|false alarm|test call|wrong number|no emergency/.test(lower)
  ) {
    return {
      title: `Unverified / False Call — ${shortLocation}`,
      priority: "LOW",
      requiredTypes: ["POLICE"],
      summary: `Caller indicates no active emergency at ${address} ("${clean}").`,
      recommendation: "Hold emergency fleet; log caller ID and optionally dispatch 1 local PCR for routine verification.",
    };
  }

  const services = new Set<ServiceType>();
  const tags: string[] = [];
  const actions: string[] = [];

  const hasShootingOrWeapon = /murder|gun|shoot|shot|bullet|rifle|pistol|stab|knife|hostage|terror/.test(lower);
  const hasGangOrViolence = /gang|mob|riot|brawl|assault|fight|attack|robbery|looting/.test(lower);
  const hasFire = /fire|flames|burning|smoke|blast|explosion|cylinder|short circuit|transformer/.test(lower);
  const hasHazmat = /chemical|ammonia|gas leak|toxic|acid|fuel spill|petrol|diesel/.test(lower);
  const hasCollapse = /collapse|trapped|debris|scaffolding|building fell|wall fell/.test(lower);
  const hasTraumaOrMedical = /injur|bleed|unconscious|heart|cardiac|breath|burn|fracture|hit|run over|dead|killed|casualt|worker/.test(lower);
  const hasTrafficBlock = /crash|collision|pileup|car|bus|truck|lorry|bike|auto|road.*block|blocked|flyover|highway/.test(lower);
  const hasNoiseOrMinor = /noise|loudspeaker|diwali|firecracker|parking|argument/.test(lower);

  if (hasShootingOrWeapon) {
    services.add("POLICE");
    tags.push("Armed Threat");
    actions.push("deploy armed Interceptor/PCR units to secure perimeter");
  }
  if (hasGangOrViolence) {
    services.add("POLICE");
    tags.push("Violent Altercation");
    actions.push("dispatch multiple Rakshak patrol units for crowd containment");
  }
  if (hasFire || hasHazmat || hasCollapse) {
    services.add("FIRE");
    tags.push(hasHazmat ? "Hazmat / Fire" : hasCollapse ? "Structural Rescue" : "Active Fire");
    actions.push("send Fire Water/Foam Tender & RIV rescue crew");
  }
  if (hasTraumaOrMedical || hasShootingOrWeapon || hasCollapse) {
    services.add("EMS");
    tags.push("Medical Trauma");
    actions.push("dispatch nearest 108 ALS/BLS ambulance for casualty stabilization");
  }
  if (hasTrafficBlock || hasFire) {
    services.add("POLICE");
    if (hasTrafficBlock) {
      tags.push("Roadway Obstruction");
      actions.push("assign traffic PCR to divert oncoming vehicles");
    }
  }
  if (services.size === 0) {
    services.add("POLICE");
    tags.push(hasNoiseOrMinor ? "Civic / Noise Complaint" : "Field Check");
    actions.push("route nearest beat patrol car to inspect and resolve");
  }

  const isCritical =
    hasShootingOrWeapon ||
    hasFire ||
    hasHazmat ||
    hasCollapse ||
    hasTraumaOrMedical ||
    hasGangOrViolence;

  const isLow = !isCritical && hasNoiseOrMinor && !hasTraumaOrMedical;

  const headlinePrefix = tags.slice(0, 2).join(" & ");
  const title = `${headlinePrefix} — ${shortLocation}`;
  const summary = `112 report at ${address}: ${clean.charAt(0).toUpperCase() + clean.slice(1)}${clean.endsWith(".") ? "" : "."}`;
  const recommendation =
    actions.length > 0
      ? `Recommended: ${actions.join("; ")}.`
      : "Recommended: Dispatch nearest available patrol unit to assess scene.";

  return {
    title,
    priority: isCritical ? "CRITICAL" : isLow ? "LOW" : "HIGH",
    requiredTypes: Array.from(services),
    summary,
    recommendation,
  };
}

async function generateSimulatedScenario(recentTitles: string[]): Promise<SimulatedScenario> {
  const seed = HYDERABAD_SIM_SEEDS[Math.floor(Math.random() * HYDERABAD_SIM_SEEDS.length)];
  const lat = Number((seed.lat + (Math.random() - 0.5) * 0.008).toFixed(5));
  const lng = Number((seed.lng + (Math.random() - 0.5) * 0.008).toFixed(5));

  if (!process.env.GEMINI_API_KEY) {
    const fallbackSamples = [
      "RTC city bus brake failure hit two autos near the signal; 5 passengers injured and diesel leaking on road.",
      "Short circuit sparked a basement server room fire in a commercial complex; thick smoke trapping staff on 2nd floor.",
      "Two rival groups clashing with rods outside a late-night eatery; 3 people bleeding on the pavement.",
      "Construction crane boom tilted onto power lines, snapping live cables across traffic lanes.",
      "55-year-old commuter collapsed with acute chest pain at the metro concourse entrance.",
    ];
    const sample = fallbackSamples[Math.floor(Math.random() * fallbackSamples.length)];
    return {
      ...dynamicFallbackTriage(sample, seed.area),
      address: seed.area,
      lat,
      lng,
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Generate ONE realistic, unique 112 emergency incident in Hyderabad, India near "${seed.area}" (${lat}, ${lng}).
Make the headline, summary, and dispatch recommendation completely specific to the scenario (never use generic placeholders).
Avoid repeating these recent headlines: ${recentTitles.join(" | ") || "None"}.`,
      config: {
        temperature: 1.15,
        safetySettings: SAFETY_SETTINGS,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "Specific 4-7 word tactical incident headline" },
            priority: { type: Type.STRING, enum: ["CRITICAL", "HIGH", "LOW"] },
            requiredTypes: {
              type: Type.ARRAY,
              items: { type: Type.STRING, enum: ["EMS", "FIRE", "POLICE"] },
              description: "All emergency agencies needed (1 to 3)",
            },
            summary: { type: Type.STRING, description: "Concise 1-2 sentence operational briefing of what happened" },
            recommendation: { type: Type.STRING, description: "1 sentence tactical dispatch recommendation naming exact unit roles needed" },
          },
          required: ["title", "priority", "requiredTypes", "summary", "recommendation"],
        },
      },
    });

    if (!response.text) {
      return { ...dynamicFallbackTriage("Multi-vehicle collision with injuries", seed.area), address: seed.area, lat, lng };
    }

    const parsed = JSON.parse(response.text) as TriageResult;
    return {
      title: parsed.title,
      priority: parsed.priority,
      requiredTypes: normalizeServices(parsed.requiredTypes),
      summary: parsed.summary,
      recommendation: parsed.recommendation,
      address: seed.area,
      lat,
      lng,
    };
  } catch (err) {
    console.error("Gemini simulation error:", err);
    return {
      ...dynamicFallbackTriage("High-voltage cable snap and vehicle collision blocking junction", seed.area),
      address: seed.area,
      lat,
      lng,
    };
  }
}

async function triageWithGemini(transcript: string, address: string): Promise<TriageResult> {
  if (!process.env.GEMINI_API_KEY) {
    return dynamicFallbackTriage(transcript, address);
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `You are an expert 112 Computer-Aided Dispatch (CAD) AI in Hyderabad, India.
Analyze this caller transcript at "${address}":
"${transcript}"

Rules:
- Create a specific, non-generic tactical headline describing the exact incident.
- Rewrite the raw caller text into a crisp 1-2 sentence operational CAD summary.
- If it is a prank/false call ("nothing happened", "fake call") or trivial noise complaint with no injuries, set priority to "LOW".
- Recommend ALL departments needed (e.g., if a road worker is injured and a car is on fire blocking the road, return ["FIRE", "EMS", "POLICE"]).
- Write a specific 1-sentence tactical dispatch recommendation explaining what units to send and why.`,
      config: {
        safetySettings: SAFETY_SETTINGS,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            priority: { type: Type.STRING, enum: ["CRITICAL", "HIGH", "LOW"] },
            requiredTypes: {
              type: Type.ARRAY,
              items: { type: Type.STRING, enum: ["EMS", "FIRE", "POLICE"] },
            },
            summary: { type: Type.STRING },
            recommendation: { type: Type.STRING },
          },
          required: ["title", "priority", "requiredTypes", "summary", "recommendation"],
        },
      },
    });

    if (!response.text) return dynamicFallbackTriage(transcript, address);
    const parsed = JSON.parse(response.text) as TriageResult;
    return {
      title: parsed.title,
      priority: parsed.priority,
      requiredTypes: normalizeServices(parsed.requiredTypes),
      summary: parsed.summary,
      recommendation: parsed.recommendation,
    };
  } catch (err) {
    console.error("Gemini triage fallback triggered:", err);
    return dynamicFallbackTriage(transcript, address);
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
    let finalRecommendation: string;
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
      finalRecommendation = scenario.recommendation;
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
      finalRecommendation = triage.recommendation;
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
        recommendation: finalRecommendation,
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
      message: `${mode === "simulate" ? "112 Sim" : "Manual Intake"} [${finalPriority} • ${finalServices.join("+")}]: ${finalTitle}`,
    });

    return res.status(201).json({ incident: created });
  } catch (error) {
    console.error("Error creating incident:", error);
    return res.status(500).json({ error: "Failed to log emergency call" });
  }
}
