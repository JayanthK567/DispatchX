import type { VercelRequest, VercelResponse } from "@vercel/node";
import { GoogleGenAI, Type } from "@google/genai";
import { db } from "../db/index.js";
import { incidentLogs, incidents } from "../db/schema.js";

interface TriageResult {
  title: string;
  priority: "CRITICAL" | "HIGH" | "LOW";
  requiredType: "EMS" | "FIRE" | "POLICE";
  summary: string;
}

function fallbackTriage(transcript: string): TriageResult {
  const lower = transcript.toLowerCase();
  if (lower.includes("fire") || lower.includes("smoke") || lower.includes("blast")) {
    return {
      title: "Reported Structure / Vehicle Fire",
      priority: "CRITICAL",
      requiredType: "FIRE",
      summary: transcript,
    };
  }
  if (
    lower.includes("crash") ||
    lower.includes("injured") ||
    lower.includes("unconscious") ||
    lower.includes("medical") ||
    lower.includes("heart")
  ) {
    return {
      title: "Medical / Trauma Emergency",
      priority: "CRITICAL",
      requiredType: "EMS",
      summary: transcript,
    };
  }
  return {
    title: "Public Safety / Traffic Disturbance",
    priority: "HIGH",
    requiredType: "POLICE",
    summary: transcript,
  };
}

async function triageWithGemini(transcript: string, address: string): Promise<TriageResult> {
  if (!process.env.GEMINI_API_KEY) {
    return fallbackTriage(transcript);
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `You are an emergency 112/911 CAD triage AI in Hyderabad, India.
Analyze this incoming caller transcript at "${address}" and classify the emergency:
"${transcript}"`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: "Concise 4-6 word tactical headline for the dispatch board",
            },
            priority: {
              type: Type.STRING,
              enum: ["CRITICAL", "HIGH", "LOW"],
              description: "CRITICAL for life-threatening/fire/trauma, HIGH for active hazards/crime, LOW for minor issues",
            },
            requiredType: {
              type: Type.STRING,
              enum: ["EMS", "FIRE", "POLICE"],
              description: "Primary emergency service required",
            },
            summary: {
              type: Type.STRING,
              description: "1-2 sentence clean dispatcher summary highlighting injuries or hazards",
            },
          },
          required: ["title", "priority", "requiredType", "summary"],
        },
      },
    });

    if (!response.text) return fallbackTriage(transcript);
    return JSON.parse(response.text) as TriageResult;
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
    const { transcript, address, lat, lng } = req.body ?? {};

    if (!transcript || !address || typeof lat !== "number" || typeof lng !== "number") {
      return res.status(400).json({ error: "transcript, address, lat, and lng are required" });
    }

    const triage = await triageWithGemini(String(transcript), String(address));

    const [created] = await db
      .insert(incidents)
      .values({
        title: triage.title,
        description: triage.summary,
        priority: triage.priority,
        requiredType: triage.requiredType,
        address: String(address),
        lat,
        lng,
      })
      .returning();

    await db.insert(incidentLogs).values({
      incidentId: created.id,
      message: `AI Triage [${triage.priority} • ${triage.requiredType}]: ${triage.title} at ${address}`,
    });

    return res.status(201).json({ incident: created, triage });
  } catch (error) {
    console.error("Error creating incident:", error);
    return res.status(500).json({ error: "Failed to log emergency call" });
  }
}
