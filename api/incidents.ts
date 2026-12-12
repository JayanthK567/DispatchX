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
  source: "GEMINI_AI" | "FALLBACK";
  fallbackReason?: string;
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

const DIVERSE_HYDERABAD_CALLS = [
  {
    transcript: "Chemical tanker valve ruptured near Cherlapally Phase 2 industrial gate; thick yellow fumes spreading and 5 workers unconscious.",
    address: "IDA Cherlapally Phase II, North-East Hyderabad",
    lat: 17.4635,
    lng: 78.6042,
  },
  {
    transcript: "High-speed pileup involving 4 cars and a school van on Outer Ring Road Exit 19; fuel leaking and 3 passengers trapped inside.",
    address: "ORR Exit 19, Gachibowli, West Hyderabad",
    lat: 17.4342,
    lng: 78.3428,
  },
  {
    transcript: "Commercial kitchen LPG cylinder exploded on 3rd floor near Secunderabad Station; heavy fire spreading to adjacent textile shops.",
    address: "RP Road, Secunderabad, North-Central Hyderabad",
    lat: 17.4358,
    lng: 78.4965,
  },
  {
    transcript: "Armed gang robbed a jewellery showroom near Charminar and opened fire while fleeing; security guard shot in the leg.",
    address: "Laad Bazaar Road, Charminar, South Hyderabad",
    lat: 17.3624,
    lng: 78.4732,
  },
  {
    transcript: "52-year-old software engineer collapsed with severe cardiac arrest in Mindspace Tower 9 lobby; security performing CPR.",
    address: "Raheja Mindspace, Madhapur, West Hyderabad",
    lat: 17.4426,
    lng: 78.3818,
  },
  {
    transcript: "Under-construction flyover steel shuttering collapsed onto two autos near LB Nagar junction; 4 commuters pinned under debris.",
    address: "LB Nagar X Roads, South-East Hyderabad",
    lat: 17.3489,
    lng: 78.5504,
  },
  {
    transcript: "Two rival groups clashing with iron rods and stones outside a late-night food court in Kukatpally; 3 people with severe head injuries.",
    address: "KPHB Main Road, Kukatpally, North-West Hyderabad",
    lat: 17.4912,
    lng: 78.3945,
  },
  {
    transcript: "33kV substation transformer caught fire beside a residential apartment in Uppal; thick smoke filling staircase with elderly residents.",
    address: "Uppal Ring Road, East Hyderabad",
    lat: 17.4038,
    lng: 78.5582,
  },
  {
    transcript: "Speeding lorry lost control on PVNR Expressway ramp at Rajendranagar, ramming three bikes; multiple riders critically injured.",
    address: "PVNR Expressway Pillar 240, Rajendranagar, South-West Hyderabad",
    lat: 17.3412,
    lng: 78.4265,
  },
  {
    transcript: "Passenger train brake fire and heavy smoke reported near Alwal railway crossing; commuters evacuating onto road blocking traffic.",
    address: "Alwal Railway Gate, Far North Hyderabad",
    lat: 17.5032,
    lng: 78.5064,
  },
  {
    transcript: "Loud DJ speakers and unauthorized street party blocking residential lane in Banjara Hills Road No. 12; no injuries reported.",
    address: "Road No. 12, Banjara Hills, Central-West Hyderabad",
    lat: 17.4123,
    lng: 78.4392,
  },
  {
    transcript: "Basement garment godown ablaze in Begum Bazar narrow lane; thick black smoke and risk of collapse to neighboring buildings.",
    address: "Begum Bazar, Afzal Gunj, South-Central Hyderabad",
    lat: 17.3768,
    lng: 78.4712,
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

function dynamicFallbackTriage(
  transcript: string,
  address: string,
  fallbackReason?: string
): TriageResult {
  const clean = transcript.trim().replace(/\s+/g, " ");
  const lower = clean.toLowerCase();
  const shortLocation = address.split(",")[0].trim();

  if (/fake call|prank|nothing happened|false alarm|test call|wrong number|no emergency/.test(lower)) {
    return {
      title: `Unverified / False Call — ${shortLocation}`,
      priority: "LOW",
      requiredTypes: ["POLICE"],
      summary: `Caller indicates no active emergency at ${address} ("${clean}").`,
      recommendation: "Hold emergency fleet; dispatch 1 local PCR only if field verification is needed.",
      source: "FALLBACK",
      fallbackReason,
    };
  }

  const services = new Set<ServiceType>();
  const tags: string[] = [];
  const actions: string[] = [];

  const hasShootingOrWeapon = /murder|gun|shoot|shot|bullet|rifle|pistol|stab|knife|hostage|terror|armed/.test(lower);
  const hasGangOrViolence = /gang|mob|riot|brawl|assault|fight|attack|robbery|looting|clash/.test(lower);
  const hasFire = /fire|flames|burning|smoke|blast|explod|explosion|cylinder|short circuit|transformer/.test(lower);
  const hasHazmat = /chemical|ammonia|gas leak|toxic|acid|fuel leak|petrol|diesel|fumes|tanker/.test(lower);
  const hasCollapse = /collapse|trapped|pinned|debris|scaffolding|building fell|wall fell/.test(lower);
  const hasTraumaOrMedical = /injur|bleed|unconscious|heart|cardiac|breath|burn|fracture|hit|ramm|dead|killed|casualt|worker|cpr/.test(lower);
  const hasTrafficBlock = /crash|collision|pileup|car|bus|truck|lorry|bike|auto|road.*block|blocked|flyover|highway|expressway/.test(lower);
  const hasNoiseOrMinor = /noise|loud|dj|speaker|party|diwali|firecracker|parking/.test(lower);

  if (hasShootingOrWeapon) {
    services.add("POLICE");
    tags.push("Armed Threat");
    actions.push("deploy armed Interceptor/PCR units to secure perimeter");
  }
  if (hasGangOrViolence) {
    services.add("POLICE");
    tags.push("Violent Clash");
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
    actions.push("dispatch nearest 108 ALS/BLS ambulance for casualty care");
  }
  if (hasTrafficBlock || hasFire) {
    services.add("POLICE");
    if (hasTrafficBlock) {
      tags.push("Highway / Roadway Incident");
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

  return {
    title: `${tags.slice(0, 2).join(" & ")} — ${shortLocation}`,
    priority: isCritical ? "CRITICAL" : isLow ? "LOW" : "HIGH",
    requiredTypes: Array.from(services),
    summary: `112 report at ${address}: ${clean.charAt(0).toUpperCase() + clean.slice(1)}${clean.endsWith(".") ? "" : "."}`,
    recommendation:
      actions.length > 0
        ? `Recommended: ${actions.join("; ")}.`
        : "Recommended: Dispatch nearest available patrol unit to assess scene.",
    source: "FALLBACK",
    fallbackReason,
  };
}

async function generateSimulatedScenario(recentTitles: string[]): Promise<SimulatedScenario> {
  const pickVariedFallback = (reason: string): SimulatedScenario => {
    const unused = DIVERSE_HYDERABAD_CALLS.filter(
      (c) => !recentTitles.some((t) => t.toLowerCase().includes(c.address.split(",")[0].toLowerCase()))
    );
    const pool = unused.length > 0 ? unused : DIVERSE_HYDERABAD_CALLS;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    const lat = Number((chosen.lat + (Math.random() - 0.5) * 0.006).toFixed(5));
    const lng = Number((chosen.lng + (Math.random() - 0.5) * 0.006).toFixed(5));

    return {
      ...dynamicFallbackTriage(chosen.transcript, chosen.address, reason),
      address: chosen.address,
      lat,
      lng,
    };
  };

  if (!process.env.GEMINI_API_KEY) {
    return pickVariedFallback("GEMINI_API_KEY missing in Vercel env");
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Generate ONE completely original, realistic 112 emergency call anywhere across Greater Hyderabad, India (vary across North, South, East, West, and Central Hyderabad: e.g. Alwal, Cherlapally, Uppal, LB Nagar, Rajendranagar, Kondapur, Financial District, Madhapur, Kukatpally, Secunderabad, Charminar, Banjara Hills).
Vary the scenario type (industrial chemical leak, multi-car ORR crash, commercial fire, cardiac arrest, armed crime, scaffolding collapse, transformer explosion, highway bus collision, minor noise complaint).
Do NOT repeat these recent headlines: ${recentTitles.join(" | ") || "None"}.`,
      config: {
        temperature: 1.2,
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
            },
            summary: { type: Type.STRING, description: "2-sentence realistic 112 caller briefing" },
            recommendation: { type: Type.STRING, description: "1-sentence tactical dispatch recommendation" },
            address: { type: Type.STRING, description: "Specific landmark & area in Hyderabad" },
            lat: { type: Type.NUMBER, description: "Latitude between 17.33 and 17.51" },
            lng: { type: Type.NUMBER, description: "Longitude between 78.33 and 78.61" },
          },
          required: ["title", "priority", "requiredTypes", "summary", "recommendation", "address", "lat", "lng"],
        },
      },
    });

    if (!response.text) {
      return pickVariedFallback("Empty response from Gemini");
    }

    const parsed = JSON.parse(response.text) as SimulatedScenario;
    const lat = Math.min(17.52, Math.max(17.32, Number(parsed.lat) || 17.4239));
    const lng = Math.min(78.62, Math.max(78.32, Number(parsed.lng) || 78.4485));

    return {
      title: parsed.title,
      priority: parsed.priority,
      requiredTypes: normalizeServices(parsed.requiredTypes),
      summary: parsed.summary,
      recommendation: parsed.recommendation,
      address: parsed.address,
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      source: "GEMINI_AI",
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message.slice(0, 80) : "Gemini request failed";
    console.error("Gemini simulation error:", err);
    return pickVariedFallback(msg);
  }
}

async function triageWithGemini(transcript: string, address: string): Promise<TriageResult> {
  if (!process.env.GEMINI_API_KEY) {
    return dynamicFallbackTriage(transcript, address, "GEMINI_API_KEY missing in Vercel env");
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
- If it is a prank/false call ("nothing happened", "fake call") or minor noise complaint with no injuries, set priority to "LOW".
- Recommend ALL departments needed (e.g., if a worker is injured and a car is on fire blocking the road, return ["FIRE", "EMS", "POLICE"]).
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

    if (!response.text) {
      return dynamicFallbackTriage(transcript, address, "Empty response from Gemini");
    }

    const parsed = JSON.parse(response.text) as TriageResult;
    return {
      title: parsed.title,
      priority: parsed.priority,
      requiredTypes: normalizeServices(parsed.requiredTypes),
      summary: parsed.summary,
      recommendation: parsed.recommendation,
      source: "GEMINI_AI",
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message.slice(0, 80) : "Gemini request failed";
    console.error("Gemini triage fallback triggered:", err);
    return dynamicFallbackTriage(transcript, address, msg);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Quick diagnostic endpoint: GET /api/incidents
  if (req.method === "GET") {
    return res.status(200).json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      model: "gemini-2.5-flash",
    });
  }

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
    let engineTag: string;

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
      engineTag =
        scenario.source === "GEMINI_AI"
          ? "Gemini AI Sim"
          : `112 Sim (${scenario.fallbackReason ?? "Fallback"})`;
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
      engineTag =
        triage.source === "GEMINI_AI"
          ? "Gemini Triage"
          : `Manual Intake (${triage.fallbackReason ?? "Fallback"})`;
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
      message: `${engineTag} [${finalPriority} • ${finalServices.join("+")}]: ${finalTitle}`,
    });

    return res.status(201).json({ incident: created });
  } catch (error) {
    console.error("Error creating incident:", error);
    return res.status(500).json({ error: "Failed to log emergency call" });
  }
}
