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
    transcript: "Two rival groups clashing with iron rods outside a food court in Kukatpally; 3 people bleeding with head injuries.",
    address: "KPHB Main Road, Kukatpally, North-West Hyderabad",
    lat: 17.4912,
    lng: 78.3945,
  },
  {
    transcript: "33kV substation transformer caught fire beside an apartment in Uppal; thick smoke filling staircase with elderly residents trapped.",
    address: "Uppal Ring Road, East Hyderabad",
    lat: 17.4038,
    lng: 78.5582,
  },
  {
    transcript: "Two cars collided at Begumpet flyover ramp causing heavy evening traffic gridlock; minor bumper damage and no injuries reported.",
    address: "Begumpet Flyover, Central-North Hyderabad",
    lat: 17.4436,
    lng: 78.4673,
  },
  {
    transcript: "Illegal sand-laden tipper truck broke down blocking two lanes on NH-65 near Miyapur; no fire and no injuries.",
    address: "Miyapur Metro Terminal, NH-65, North-West Hyderabad",
    lat: 17.4968,
    lng: 78.3548,
  },
  {
    transcript: "Loud DJ speakers and unauthorized late-night street party blocking residential lane in Banjara Hills Road No. 12; no injuries reported.",
    address: "Road No. 12, Banjara Hills, Central-West Hyderabad",
    lat: 17.4123,
    lng: 78.4392,
  },
  {
    transcript: "Abandoned bag and suspicious unattended motorcycle parked outside Abids GPO gate; area crowded with shoppers, no blast or injuries.",
    address: "Abids GPO Circle, Central Hyderabad",
    lat: 17.3914,
    lng: 78.4765,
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

function stripNegations(text: string): string {
  return text
    .toLowerCase()
    .replace(
      /\b(no|without|zero|none|not|nobody)\s+(active\s+)?(injur\w*|casualt\w*|fire\w*|flame\w*|smoke|weapon\w*|gun\w*|bleed\w*|hurt|damage|victim\w*|trap\w*|blast\w*)/g,
      " "
    );
}

function dynamicFallbackTriage(
  transcript: string,
  address: string,
  fallbackReason?: string
): TriageResult {
  const clean = transcript.trim().replace(/\s+/g, " ");
  const lower = clean.toLowerCase();
  const positiveText = stripNegations(clean);
  const shortLocation = address.split(",")[0].trim();

  // 1. False / Prank Calls -> LOW
  if (/fake call|prank|nothing happened|false alarm|test call|wrong number|no emergency/.test(lower)) {
    return {
      title: `Unverified / False Call — ${shortLocation}`,
      priority: "LOW",
      requiredTypes: ["POLICE"],
      summary: `Caller reports no active emergency at ${address} ("${clean}").`,
      recommendation: "Hold emergency fleet; log caller ID and assign 1 local beat patrol only if routine check is needed.",
      source: "FALLBACK",
      fallbackReason,
    };
  }

  const services = new Set<ServiceType>();
  const tags: string[] = [];
  const actions: string[] = [];

  const hasShootingOrWeapon = /murder|gun|shoot|shot|bullet|rifle|pistol|stab|knife|hostage|terror|armed/.test(positiveText);
  const hasSuspiciousObject = /suspicious|unattended bag|bomb|explosive/.test(positiveText);
  const hasGangOrViolence = /gang|mob|riot|brawl|assault|fight|attack|robbery|looting|clash/.test(positiveText);
  const hasFire = /fire|flames|burning|smoke|blast|explod|explosion|cylinder|short circuit|transformer/.test(positiveText);
  const hasHazmat = /chemical|ammonia|gas leak|toxic|acid|fuel leak|petrol|diesel|fumes|tanker/.test(positiveText);
  const hasCollapse = /collapse|trapped|pinned|debris|scaffolding|building fell|wall fell/.test(positiveText);
  const hasTraumaOrMedical = /injur|bleed|unconscious|heart|cardiac|breath|burn|fracture|ramm|dead|killed|casualt|cpr/.test(positiveText);
  const hasTrafficOrObstruction = /crash|collision|pileup|gridlock|broke down|road.*block|blocked|flyover|highway|expressway/.test(positiveText);
  const hasNoiseOrCivic = /noise|loud|dj|speaker|party|diwali|firecracker|parking/.test(positiveText);

  if (hasShootingOrWeapon) {
    services.add("POLICE");
    tags.push("Armed Threat");
    actions.push("deploy armed Tactical Interceptors to lock down perimeter & exit routes");
  }
  if (hasSuspiciousObject) {
    services.add("POLICE");
    tags.push("Suspicious Object Alert");
    actions.push("send PCR units to cordon off area and request bomb disposal squad");
  }
  if (hasGangOrViolence) {
    services.add("POLICE");
    tags.push("Violent Altercation");
    actions.push("dispatch Rakshak patrol units with crowd-control gear");
  }
  if (hasFire || hasHazmat || hasCollapse) {
    services.add("FIRE");
    tags.push(hasHazmat ? "Hazmat / Fire" : hasCollapse ? "Structural Rescue" : "Active Fire");
    actions.push(
      hasHazmat
        ? "send Foam/Hazmat Tender & SCBA breathing crew"
        : hasCollapse
        ? "dispatch Fire Rescue Tender with hydraulic cutters"
        : "send Fire Water Tender & RIV rapid suppression unit"
    );
  }
  if (hasTraumaOrMedical || hasShootingOrWeapon || hasCollapse) {
    services.add("EMS");
    tags.push("Medical Trauma");
    actions.push("dispatch nearest 108 ALS ambulance for trauma stabilization");
  }
  if (hasTrafficOrObstruction || hasFire || hasHazmat) {
    services.add("POLICE");
    if (hasTrafficOrObstruction && !hasShootingOrWeapon && !hasGangOrViolence) {
      tags.push("Traffic Obstruction");
      actions.push("send 1 Traffic PCR unit to clear lanes and divert oncoming vehicles");
    } else if (hasFire || hasHazmat) {
      actions.push("assign local PCR to secure outer cordon");
    }
  }
  if (services.size === 0) {
    services.add("POLICE");
    if (hasNoiseOrCivic) {
      tags.push("Noise / Civic Complaint");
      actions.push("send 1 local Rakshak PCR with PA loudhailer to disperse crowd & shut down speakers");
    } else {
      tags.push("Routine Field Check");
      actions.push("route 1 nearest patrol unit to inspect and report");
    }
  }

  // Strict 3-tier priority calibration:
  // CRITICAL: life-threatening violence, active fire, hazmat, collapse, or confirmed medical trauma
  // HIGH: non-injury traffic gridlock, suspicious unattended items, or minor property damage
  // LOW: noise/DJ complaints, parking disputes, or minor civic disturbances with zero injuries
  const isCritical =
    hasShootingOrWeapon ||
    hasFire ||
    hasHazmat ||
    hasCollapse ||
    hasTraumaOrMedical ||
    hasGangOrViolence;

  const isLow =
    !isCritical &&
    (hasNoiseOrCivic || (!hasTrafficOrObstruction && !hasSuspiciousObject));

  const title = `${tags.slice(0, 2).join(" & ")} — ${shortLocation}`;
  const formattedSentence = clean.charAt(0).toUpperCase() + clean.slice(1) + (clean.endsWith(".") ? "" : ".");
  const recommendation =
    actions.length > 0
      ? `${actions[0].charAt(0).toUpperCase() + actions[0].slice(1)}${actions.length > 1 ? `; ${actions.slice(1).join("; ")}.` : "."}`
      : "Dispatch 1 nearest patrol unit to inspect and resolve.";

  return {
    title,
    priority: isCritical ? "CRITICAL" : isLow ? "LOW" : "HIGH",
    requiredTypes: Array.from(services),
    summary: formattedSentence,
    recommendation,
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
      model: "gemini-3.5-flash-lite",
      contents: `Generate ONE realistic, unique 112 emergency call anywhere across Greater Hyderabad, India (vary across North, South, East, West, and Central Hyderabad).
Vary the severity across runs:
- ~50% CRITICAL (major fire, chemical leak, highway pileup with injuries, cardiac arrest, armed robbery)
- ~30% HIGH (non-injury traffic gridlock, suspicious unattended bag, breakdown blocking flyover, minor fender-bender)
- ~20% LOW (loud DJ party, unauthorized street noise, minor parking dispute with no injuries)
Ensure requiredTypes and recommendation match the exact severity (never send EMS if there are no injuries!).
Do NOT repeat these recent headlines: ${recentTitles.join(" | ") || "None"}.`,
      config: {
        temperature: 1.2,
        safetySettings: SAFETY_SETTINGS,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "Specific 4-7 word tactical headline" },
            priority: { type: Type.STRING, enum: ["CRITICAL", "HIGH", "LOW"] },
            requiredTypes: {
              type: Type.ARRAY,
              items: { type: Type.STRING, enum: ["EMS", "FIRE", "POLICE"] },
            },
            summary: { type: Type.STRING, description: "2-sentence realistic 112 caller briefing" },
            recommendation: { type: Type.STRING, description: "1-sentence accurate tactical dispatch instruction matching only needed agencies" },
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
    const msg = err instanceof Error ? err.message.slice(0, 100) : "Gemini request failed";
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
      model: "gemini-3.5-flash-lite",
      contents: `You are an expert 112 Computer-Aided Dispatch (CAD) AI in Hyderabad, India.
Analyze this caller transcript at "${address}":
"${transcript}"

Strict Classification Rules:
- CRITICAL: Immediate threat to life, active fire/explosion, hazmat leak, building collapse, weapons/shooting, cardiac arrest, or confirmed severe injuries.
- HIGH: Active non-lethal hazards, traffic gridlock blocking major roads, suspicious unattended objects, or property damage without life-threatening injuries.
- LOW: Noise/DJ complaints, street parties, minor parking issues, or false/prank calls with NO injuries and NO active danger.
- Do NOT include EMS if the report explicitly states "no injuries" or involves zero medical victims.
- Write a crisp 1-2 sentence operational summary and a specific 1-sentence tactical dispatch recommendation.`,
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
    const msg = err instanceof Error ? err.message.slice(0, 100) : "Gemini request failed";
    console.error("Gemini triage fallback triggered:", err);
    return dynamicFallbackTriage(transcript, address, msg);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Diagnostic check: GET /api/incidents or GET /api/incidents?ping=1
  if (req.method === "GET") {
    const keyPresent = Boolean(process.env.GEMINI_API_KEY);
    if (req.query.ping === "1" && keyPresent) {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const test = await ai.models.generateContent({
          model: "gemini-3.5-flash-lite",
          contents: "Reply with OK",
        });
        return res.status(200).json({
          ok: true,
          geminiConfigured: true,
          geminiLive: true,
          reply: test.text?.trim(),
        });
      } catch (err) {
        return res.status(200).json({
          ok: true,
          geminiConfigured: true,
          geminiLive: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return res.status(200).json({
      ok: true,
      geminiConfigured: keyPresent,
      model: "gemini-3.5-flash-lite",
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
