import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Crosshair,
  Flame,
  HeartPulse,
  MapPin,
  Plus,
  Radio,
  Shield,
  Sparkles,
  Users,
  Wrench,
  X,
} from "lucide-react";

type ServiceType = "EMS" | "FIRE" | "POLICE";

interface Station {
  id: number;
  name: string;
  department: "HOSPITAL" | "FIRE_DEPT" | "POLICE_STATION";
  lat: number;
  lng: number;
}

interface Unit {
  id: number;
  stationId: number | null;
  callsign: string;
  type: ServiceType;
  station: string;
  vehicleModel: string;
  plateNumber: string;
  crewCount: number;
  equipment: string;
  imageUrl: string;
  status: "AVAILABLE" | "DISPATCHED" | "ON_SCENE";
  lat: number;
  lng: number;
}

interface Incident {
  id: number;
  title: string;
  description: string;
  recommendation?: string;
  priority: "CRITICAL" | "HIGH" | "LOW";
  requiredType: ServiceType;
  requiredTypes?: string;
  status: "PENDING" | "ACTIVE" | "RESOLVED";
  address: string;
  lat: number;
  lng: number;
  createdAt: string;
}

interface Assignment {
  id: number;
  incidentId: number;
  unitId: number;
  etaSeconds: number | null;
}

interface IncidentLog {
  id: number;
  incidentId: number;
  message: string;
  createdAt: string;
}

interface OverlapDropdownData {
  lat: number;
  lng: number;
  x: number;
  y: number;
  stations: Station[];
  units: Unit[];
  incidents: Incident[];
}

interface UnitRoute {
  path: [number, number][];
  isReturning: boolean;
}

const HYDERABAD_ZONES = [
  { name: "HITEC City Cyber Towers, Madhapur", lat: 17.4504, lng: 78.3808 },
  { name: "Banjara Hills Road No. 12", lat: 17.4123, lng: 78.4392 },
  { name: "Secunderabad Railway Station", lat: 17.4344, lng: 78.5013 },
  { name: "Gachibowli ORR Junction", lat: 17.4401, lng: 78.3489 },
  { name: "Charminar / Laad Bazaar", lat: 17.3616, lng: 78.4747 },
  { name: "Kukatpally Housing Board (KPHB)", lat: 17.4933, lng: 78.3914 },
  { name: "Begumpet Flyover", lat: 17.4436, lng: 78.4673 },
  { name: "Uppal Ring Road Junction", lat: 17.4022, lng: 78.5601 },
  { name: "LB Nagar Cross Roads", lat: 17.3489, lng: 78.5504 },
  { name: "IDA Cherlapally Phase II", lat: 17.4662, lng: 78.6075 },
];

function getRequiredServices(inc: Incident): ServiceType[] {
  const valid: ServiceType[] = ["EMS", "FIRE", "POLICE"];
  if (inc.requiredTypes) {
    const parsed = inc.requiredTypes
      .split(",")
      .map((s) => s.trim() as ServiceType)
      .filter((s) => valid.includes(s));
    if (parsed.length > 0) return Array.from(new Set(parsed));
  }
  return valid.includes(inc.requiredType) ? [inc.requiredType] : ["POLICE"];
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatElapsed(isoDate: string): string {
  const diff = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000));
  const mins = Math.floor(diff / 60);
  const secs = diff % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

async function fetchDrivingRoute(
  from: [number, number],
  to: [number, number],
  fallbackPath?: [number, number][]
): Promise<{ path: [number, number][]; durationSeconds: number }> {
  const fallbackDistKm = haversineKm(from[0], from[1], to[0], to[1]);
  const fallbackDuration = Math.round((fallbackDistKm / 35) * 3600);

  try {
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
    const routeRes = await fetch(osrmUrl);
    const routeData = await routeRes.json();
    const route = routeData?.routes?.[0];
    if (route?.geometry?.coordinates?.length > 1) {
      const path = route.geometry.coordinates.map(
        ([lng, lat]: [number, number]) => [lat, lng] as [number, number]
      );
      return { path, durationSeconds: Math.round(route.duration) };
    }
  } catch {
    // Fall back to provided path or straight-line coordinates
  }

  return {
    path: fallbackPath && fallbackPath.length > 1 ? fallbackPath : [from, to],
    durationSeconds: fallbackDuration,
  };
}

export default function App() {
  const [stations, setStations] = useState<Station[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [logs, setLogs] = useState<IncidentLog[]>([]);
  const [resolvedCount, setResolvedCount] = useState(0);
  const [apiError, setApiError] = useState<string | null>(null);

  const [selectedIncidentId, setSelectedIncidentId] = useState<number | null>(null);
  const [unitFilter, setUnitFilter] = useState<"ALL" | ServiceType>("ALL");
  const [simulatedCoords, setSimulatedCoords] = useState<Record<number, [number, number]>>({});
  const [activeRoutes, setActiveRoutes] = useState<Record<number, UnitRoute>>({});
  const [dispatchingUnitId, setDispatchingUnitId] = useState<number | null>(null);
  const [overlapDropdown, setOverlapDropdown] = useState<OverlapDropdownData | null>(null);
  const [, setTick] = useState(0);

  // Manual Call Intake Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedZoneIdx, setSelectedZoneIdx] = useState(0);
  const [customCoords, setCustomCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [transcript, setTranscript] = useState("");
  const [submittingCall, setSubmittingCall] = useState(false);
  const [simulatingCall, setSimulatingCall] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const unitTimersRef = useRef<Record<number, number>>({});

  const clearUnitAnimation = useCallback((unitId: number) => {
    const existingTimer = unitTimersRef.current[unitId];
    if (existingTimer !== undefined) {
      clearInterval(existingTimer);
      delete unitTimersRef.current[unitId];
    }
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch("/api/state");
      if (!res.ok) {
        const text = await res.text();
        setApiError(`API ${res.status}: ${text.slice(0, 140)}`);
        return;
      }
      const data = await res.json();
      setApiError(null);
      setStations(data.stations ?? []);
      setUnits(data.units ?? []);
      setIncidents(data.incidents ?? []);
      setAssignments(data.assignments ?? []);
      setLogs(data.logs ?? []);
      setResolvedCount(data.resolvedCount ?? 0);

      setSelectedIncidentId((prev) => {
        if (prev && (data.incidents ?? []).some((i: Incident) => i.id === prev)) return prev;
        return data.incidents?.[0]?.id ?? null;
      });
    } catch (err) {
      setApiError(err instanceof Error ? err.message : "Failed to reach /api/state");
    }
  }, []);

  useEffect(() => {
    fetchState();
    const poll = window.setInterval(fetchState, 8000);
    const clock = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [fetchState]);

  // Initialize Key-Free OpenStreetMap Leaflet Instance (Manual Zoom Only)
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [17.4239, 78.4485],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      setOverlapDropdown(null);
      setCustomCoords({
        lat: Number(e.latlng.lat.toFixed(5)),
        lng: Number(e.latlng.lng.toFixed(5)),
      });
      setTranscript("");
      setIsModalOpen(true);
    });

    map.on("movestart zoomstart", () => {
      setOverlapDropdown(null);
    });

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 100);

    return () => {
      clearTimeout(resizeTimer);
      Object.values(unitTimersRef.current).forEach((id) => clearInterval(id));
      unitTimersRef.current = {};
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Helper: Find all overlapping stations, units, and incidents near a clicked point
  const openOverlapMenuAt = useCallback(
    (lat: number, lng: number) => {
      const map = mapRef.current;
      if (!map) return;

      const clickPt = map.latLngToContainerPoint([lat, lng]);
      const RADIUS_PX = 34;

      const nearbyStations = stations.filter((s) => {
        const pt = map.latLngToContainerPoint([s.lat, s.lng]);
        return clickPt.distanceTo(pt) <= RADIUS_PX;
      });

      const nearbyUnits = units.filter((u) => {
        const [uLat, uLng] = simulatedCoords[u.id] ?? [u.lat, u.lng];
        const pt = map.latLngToContainerPoint([uLat, uLng]);
        return clickPt.distanceTo(pt) <= RADIUS_PX;
      });

      const nearbyIncidents = incidents.filter((inc) => {
        const pt = map.latLngToContainerPoint([inc.lat, inc.lng]);
        return clickPt.distanceTo(pt) <= RADIUS_PX;
      });

      setOverlapDropdown({
        lat,
        lng,
        x: clickPt.x,
        y: clickPt.y,
        stations: nearbyStations,
        units: nearbyUnits,
        incidents: nearbyIncidents,
      });
    },
    [stations, units, incidents, simulatedCoords]
  );

  // Render Department Offices, En-Route/Returning Units, Incidents & Routes
  useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();

    // 1. Outbound (Sky Blue) & Return-to-Base (Emerald) Route Polylines
    Object.values(activeRoutes).forEach(({ path, isReturning }) => {
      if (path.length > 1) {
        L.polyline(path, {
          color: isReturning ? "#10b981" : "#38bdf8",
          weight: 4,
          opacity: 0.9,
          dashArray: "8, 6",
        }).addTo(group);
      }
    });

    // 2. Department Office / Station Markers
    stations.forEach((st) => {
      const assignedAtBase = units.filter((u) => {
        const [uLat, uLng] = simulatedCoords[u.id] ?? [u.lat, u.lng];
        return Math.abs(uLat - st.lat) < 0.0004 && Math.abs(uLng - st.lng) < 0.0004;
      });

      const isHospital = st.department === "HOSPITAL";
      const isFire = st.department === "FIRE_DEPT";

      const badgeBg = isHospital
        ? "bg-emerald-950 border-emerald-400 text-emerald-300"
        : isFire
        ? "bg-orange-950 border-orange-400 text-orange-300"
        : "bg-blue-950 border-blue-400 text-blue-300";

      const symbolSvg = isHospital
        ? `<svg class="h-3.5 w-3.5 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 6v12M6 12h12"/><rect x="3" y="3" width="18" height="18" rx="3"/></svg>`
        : isFire
        ? `<svg class="h-3.5 w-3.5 text-orange-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`
        : `<svg class="h-3.5 w-3.5 text-blue-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`;

      const shortLabel = isHospital ? "HOSPITAL" : isFire ? "FIRE STN" : "POLICE PS";

      const icon = L.divIcon({
        className: "",
        html: `
          <div class="${badgeBg} flex items-center gap-1 rounded-lg border-2 px-2 py-1 text-[10px] font-extrabold shadow-lg whitespace-nowrap cursor-pointer">
            ${symbolSvg}
            <span>${shortLabel}</span>
            <span class="ml-0.5 rounded bg-white/15 px-1 text-[9px] text-white">▼ ${assignedAtBase.length}</span>
          </div>
        `,
        iconSize: [106, 26],
        iconAnchor: [53, 13],
      });

      const marker = L.marker([st.lat, st.lng], { icon, zIndexOffset: 200 }).addTo(group);
      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        openOverlapMenuAt(st.lat, st.lng);
      });
    });

    // 3. Dispatched & Returning-to-Base Vehicle Markers
    units.forEach((unit) => {
      const [lat, lng] = simulatedCoords[unit.id] ?? [unit.lat, unit.lng];
      const homeStation = stations.find((s) => s.id === unit.stationId || s.name === unit.station);
      const isReturning = Boolean(activeRoutes[unit.id]?.isReturning);
      const isAtHomeBase =
        !isReturning &&
        homeStation &&
        Math.abs(lat - homeStation.lat) < 0.0004 &&
        Math.abs(lng - homeStation.lng) < 0.0004;

      if (isAtHomeBase) return;

      const bgClass =
        unit.type === "EMS"
          ? "bg-emerald-600"
          : unit.type === "FIRE"
          ? "bg-orange-600"
          : "bg-blue-600";

      const ringClass = isReturning ? "ring-2 ring-emerald-400" : "ring-2 ring-amber-400";
      const rtbTag = isReturning
        ? `<span class="rounded bg-emerald-950/90 px-1 text-[8px] font-black text-emerald-300">RTB</span>`
        : "";

      const icon = L.divIcon({
        className: "",
        html: `
          <div class="${bgClass} ${ringClass} flex items-center gap-1 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded border border-white shadow-md whitespace-nowrap cursor-pointer">
            <img src="${unit.imageUrl}" alt="${unit.plateNumber}" class="h-3.5 w-6 rounded-xs object-cover bg-slate-900" />
            <span>${unit.plateNumber}</span>
            ${rtbTag}
          </div>
        `,
        iconSize: [isReturning ? 132 : 110, 24],
        iconAnchor: [isReturning ? 66 : 55, 12],
      });

      const marker = L.marker([lat, lng], { icon, zIndexOffset: 400 }).addTo(group);
      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        openOverlapMenuAt(lat, lng);
      });
    });

    // 4. Emergency Incident Pins
    incidents.forEach((inc) => {
      const icon = L.divIcon({
        className: "",
        html: `
          <div class="relative flex h-6 w-6 items-center justify-center cursor-pointer">
            <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
            <span class="relative inline-flex rounded-full h-4 w-4 bg-red-600 border-2 border-white shadow-lg"></span>
          </div>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const marker = L.marker([inc.lat, inc.lng], { icon, zIndexOffset: 500 }).addTo(group);
      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        setSelectedIncidentId(inc.id);
        openOverlapMenuAt(inc.lat, inc.lng);
      });
    });
  }, [stations, units, incidents, simulatedCoords, activeRoutes, openOverlapMenuAt]);

  const selectedIncident = useMemo(
    () => incidents.find((i) => i.id === selectedIncidentId) ?? null,
    [incidents, selectedIncidentId]
  );

  // Track which service types are still unfulfilled for the selected incident
  const selectedIncidentNeeded = useMemo(() => {
    if (!selectedIncident) return { all: [] as ServiceType[], unfulfilled: [] as ServiceType[] };
    const all = getRequiredServices(selectedIncident);
    const dispatchedTypes = new Set(
      assignments
        .filter((a) => a.incidentId === selectedIncident.id)
        .map((a) => units.find((u) => u.id === a.unitId)?.type)
        .filter((t): t is ServiceType => Boolean(t))
    );
    const unfulfilled = all.filter((svc) => !dispatchedTypes.has(svc));
    return { all, unfulfilled };
  }, [selectedIncident, assignments, units]);

  const panToCoordinates = (lat: number, lng: number) => {
    if (!mapRef.current) return;
    setOverlapDropdown(null);
    mapRef.current.panTo([lat, lng], { animate: true, duration: 0.5 });
  };

  const animateUnitAlongRoute = useCallback(
    (
      unitId: number,
      path: [number, number][],
      options: { isReturning?: boolean; onComplete?: () => void } = {}
    ) => {
      const { isReturning = false, onComplete } = options;
      clearUnitAnimation(unitId);

      if (path.length < 2) {
        onComplete?.();
        return;
      }

      setActiveRoutes((prev) => ({
        ...prev,
        [unitId]: { path, isReturning },
      }));
      setSimulatedCoords((prev) => ({
        ...prev,
        [unitId]: path[0],
      }));

      let step = 0;
      const totalSteps = 80;
      const timer = window.setInterval(() => {
        step += 1;
        const ratio = Math.min(1, step / totalSteps);
        const exactIdx = ratio * (path.length - 1);
        const idx = Math.floor(exactIdx);
        const nextIdx = Math.min(path.length - 1, idx + 1);
        const frac = exactIdx - idx;

        const lat = path[idx][0] + (path[nextIdx][0] - path[idx][0]) * frac;
        const lng = path[idx][1] + (path[nextIdx][1] - path[idx][1]) * frac;

        setSimulatedCoords((prev) => ({ ...prev, [unitId]: [lat, lng] }));

        if (ratio >= 1) {
          clearUnitAnimation(unitId);
          onComplete?.();
        }
      }, 180);

      unitTimersRef.current[unitId] = timer;
    },
    [clearUnitAnimation]
  );

  const handleDispatch = async (unit: Unit) => {
    if (!selectedIncident || unit.status !== "AVAILABLE") return;
    setDispatchingUnitId(unit.id);

    try {
      // Start from live coordinates in case the unit is mid-return to base
      const startCoords: [number, number] = simulatedCoords[unit.id] ?? [unit.lat, unit.lng];
      const targetCoords: [number, number] = [selectedIncident.lat, selectedIncident.lng];

      const { path, durationSeconds } = await fetchDrivingRoute(startCoords, targetCoords);

      const res = await fetch("/api/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          incidentId: selectedIncident.id,
          unitId: unit.id,
          etaSeconds: durationSeconds,
        }),
      });

      if (res.ok) {
        setOverlapDropdown(null);
        animateUnitAlongRoute(unit.id, path, { isReturning: false });
        await fetchState();
      }
    } finally {
      setDispatchingUnitId(null);
    }
  };

  const handleResolve = async (incidentId: number) => {
    const resolvedIncident = incidents.find((inc) => inc.id === incidentId);
    const linkedUnits = assignments
      .filter((a) => a.incidentId === incidentId)
      .map((a) => units.find((u) => u.id === a.unitId))
      .filter((u): u is Unit => Boolean(u));

    const res = await fetch("/api/resolve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ incidentId }),
    });

    if (res.ok) {
      setOverlapDropdown(null);
      await fetchState();

      // Visually route every assigned vehicle back to its designated base station
      linkedUnits.forEach(async (unit) => {
        const homeStation = stations.find(
          (s) => s.id === unit.stationId || s.name === unit.station
        );
        const baseCoords: [number, number] = homeStation
          ? [homeStation.lat, homeStation.lng]
          : [unit.lat, unit.lng];

        const currentCoords: [number, number] =
          simulatedCoords[unit.id] ??
          (resolvedIncident ? [resolvedIncident.lat, resolvedIncident.lng] : baseCoords);

        const reversedOutbound = activeRoutes[unit.id]?.path
          ? [...activeRoutes[unit.id].path].reverse()
          : undefined;

        const { path: returnPath } = await fetchDrivingRoute(
          currentCoords,
          baseCoords,
          reversedOutbound
        );

        animateUnitAlongRoute(unit.id, returnPath, {
          isReturning: true,
          onComplete: () => {
            setSimulatedCoords((prev) => {
              const next = { ...prev };
              delete next[unit.id];
              return next;
            });
            setActiveRoutes((prev) => {
              const next = { ...prev };
              delete next[unit.id];
              return next;
            });
          },
        });
      });
    }
  };

  const handleManualIntake = async () => {
    if (!transcript.trim()) return;
    setSubmittingCall(true);
    try {
      const zone = HYDERABAD_ZONES[selectedZoneIdx];
      const payload = {
        transcript: transcript.trim(),
        address: customCoords
          ? `Pinned Location (${customCoords.lat}, ${customCoords.lng})`
          : zone.name,
        lat: customCoords ? customCoords.lat : zone.lat,
        lng: customCoords ? customCoords.lng : zone.lng,
      };

      const res = await fetch("/api/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = await res.json();
        setIsModalOpen(false);
        setCustomCoords(null);
        setTranscript("");
        await fetchState();
        if (data.incident?.id) {
          setSelectedIncidentId(data.incident.id);
        }
      }
    } finally {
      setSubmittingCall(false);
    }
  };

  const handleQuickSimulate = async () => {
    setSimulatingCall(true);
    try {
      const res = await fetch("/api/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "simulate" }),
      });

      if (res.ok) {
        const data = await res.json();
        await fetchState();
        if (data.incident?.id) {
          setSelectedIncidentId(data.incident.id);
        }
      }
    } finally {
      setSimulatingCall(false);
    }
  };

  const sortedUnits = useMemo(() => {
    const filtered = units.filter((u) => unitFilter === "ALL" || u.type === unitFilter);
    if (!selectedIncident) return filtered;

    const { all, unfulfilled } = selectedIncidentNeeded;

    return [...filtered].sort((a, b) => {
      const aTier =
        a.status !== "AVAILABLE"
          ? 3
          : unfulfilled.includes(a.type)
          ? 0
          : all.includes(a.type)
          ? 1
          : 2;
      const bTier =
        b.status !== "AVAILABLE"
          ? 3
          : unfulfilled.includes(b.type)
          ? 0
          : all.includes(b.type)
          ? 1
          : 2;

      if (aTier !== bTier) return aTier - bTier;

      const [aLat, aLng] = simulatedCoords[a.id] ?? [a.lat, a.lng];
      const [bLat, bLng] = simulatedCoords[b.id] ?? [b.lat, b.lng];
      const distA = haversineKm(aLat, aLng, selectedIncident.lat, selectedIncident.lng);
      const distB = haversineKm(bLat, bLng, selectedIncident.lat, selectedIncident.lng);
      return distA - distB;
    });
  }, [units, unitFilter, selectedIncident, selectedIncidentNeeded, simulatedCoords]);

  const availableUnitsCount = units.filter((u) => u.status === "AVAILABLE").length;

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100">
      {/* Top Command Header */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-800 bg-slate-900 px-4">
        <div className="flex items-center gap-2.5 text-base font-bold tracking-wide">
          <Radio className="h-5 w-5 text-red-500" />
          <span>DISPATCHX</span>
          <span className="rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-400">
            HYDERABAD 112 CAD
          </span>
        </div>

        <div className="hidden items-center gap-4 text-xs md:flex">
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-800/70 px-3 py-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-red-500" />
            <span className="text-slate-400">Active Calls:</span>
            <strong className="text-slate-100">{incidents.length}</strong>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-800/70 px-3 py-1.5">
            <Shield className="h-3.5 w-3.5 text-emerald-400" />
            <span className="text-slate-400">Units Ready:</span>
            <strong className="text-slate-100">
              {availableUnitsCount}/{units.length}
            </strong>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-800/70 px-3 py-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-blue-400" />
            <span className="text-slate-400">Resolved:</span>
            <strong className="text-slate-100">{resolvedCount}</strong>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handleQuickSimulate}
            disabled={simulatingCall}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 transition hover:border-slate-600 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            {simulatingCall ? "Generating Call..." : "Simulate 112 Call"}
          </button>
          <button
            onClick={() => {
              setCustomCoords(null);
              setTranscript("");
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Manual Call Intake
          </button>
        </div>
      </header>

      {apiError && (
        <div className="border-b border-red-500/40 bg-red-950/80 px-4 py-2 text-xs text-red-200">
          Backend Error — {apiError}
        </div>
      )}

      {/* Main 3-Column Workspace */}
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[340px_1fr_380px]">
        {/* Left Sidebar: Emergency Call Queue */}
        <section className="flex min-h-0 flex-col border-r border-slate-800 bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Emergency Queue ({incidents.length})</span>
            <span className="flex items-center gap-1.5 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              LIVE
            </span>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-2.5">
            {incidents.length === 0 && (
              <p className="p-3 text-xs leading-relaxed text-slate-400">
                No active emergencies. Click &ldquo;Simulate 112 Call&rdquo; or click anywhere on the map.
              </p>
            )}

            {incidents.map((inc) => {
              const incAssignments = assignments.filter((a) => a.incidentId === inc.id);
              const assignedUnits = incAssignments
                .map((a) => units.find((u) => u.id === a.unitId))
                .filter((u): u is Unit => Boolean(u));
              const dispatchedServiceTypes = new Set(assignedUnits.map((u) => u.type));
              const neededServices = getRequiredServices(inc);

              const isSelected = selectedIncidentId === inc.id;
              const borderAccent =
                inc.priority === "CRITICAL"
                  ? "border-l-red-500"
                  : inc.priority === "HIGH"
                  ? "border-l-amber-500"
                  : "border-l-blue-500";
              const badgeStyle =
                inc.priority === "CRITICAL"
                  ? "bg-red-500/20 text-red-300"
                  : inc.priority === "HIGH"
                  ? "bg-amber-500/20 text-amber-300"
                  : "bg-blue-500/20 text-blue-300";

              return (
                <div
                  key={inc.id}
                  onClick={() => setSelectedIncidentId(inc.id)}
                  className={`cursor-pointer rounded-xl border border-l-4 p-3 transition ${borderAccent} ${
                    isSelected
                      ? "border-blue-500 bg-slate-800 shadow-md shadow-blue-950/40"
                      : "border-slate-800 bg-slate-800/60 hover:border-slate-700"
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${badgeStyle}`}>
                      {inc.priority}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      {formatElapsed(inc.createdAt)}
                    </span>
                  </div>

                  {/* Multi-Service Suggestion Pills */}
                  <div className="mb-2 flex flex-wrap items-center gap-1">
                    <span className="text-[10px] font-bold uppercase text-slate-500">REQ:</span>
                    {neededServices.map((svc) => {
                      const fulfilled = dispatchedServiceTypes.has(svc);
                      const pillColor = fulfilled
                        ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                        : svc === "EMS"
                        ? "border-emerald-500/40 bg-slate-950 text-emerald-300"
                        : svc === "FIRE"
                        ? "border-orange-500/40 bg-slate-950 text-orange-300"
                        : "border-blue-500/40 bg-slate-950 text-blue-300";

                      return (
                        <span
                          key={svc}
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${pillColor}`}
                        >
                          {fulfilled && <Check className="h-2.5 w-2.5" />}
                          {svc}
                        </span>
                      );
                    })}
                  </div>

                  <h3 className="mb-1 text-sm font-bold text-slate-100">{inc.title}</h3>
                  <p className="mb-2 text-xs leading-relaxed text-slate-400">{inc.description}</p>

                  {inc.recommendation && (
                    <div className="mb-2 rounded-lg border border-blue-500/30 bg-blue-950/35 px-2.5 py-1.5 text-[11px] leading-snug text-blue-200">
                      <span className="font-bold text-blue-300">Action: </span>
                      {inc.recommendation}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1 truncate">
                      <MapPin className="h-3 w-3 shrink-0 text-slate-500" />
                      <span className="truncate">{inc.address}</span>
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        panToCoordinates(inc.lat, inc.lng);
                      }}
                      title="Pan to incident (keeps current zoom)"
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-blue-500 hover:text-blue-300"
                    >
                      <Crosshair className="h-2.5 w-2.5" />
                      Pan
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-700/70 pt-2">
                    <span className="truncate text-[11px] font-semibold text-blue-300">
                      {assignedUnits.length > 0
                        ? `Dispatched: ${assignedUnits.map((u) => u.plateNumber).join(", ")}`
                        : "Awaiting Unit Dispatch"}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleResolve(inc.id);
                      }}
                      className="shrink-0 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
                    >
                      Resolve
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Center: Live Hyderabad Tactical Map + Overlap Visual Drop-Down Box */}
        <section className="relative h-full min-h-[320px] w-full overflow-hidden bg-slate-950">
          <div ref={mapContainerRef} className="h-full w-full" />

          {overlapDropdown && (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                left: Math.min(Math.max(12, overlapDropdown.x - 150), 560),
                top: Math.min(Math.max(12, overlapDropdown.y + 18), 460),
              }}
              className="absolute z-[1200] w-80 overflow-hidden rounded-xl border border-slate-700 bg-slate-900/95 shadow-2xl backdrop-blur"
            >
              <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/90 px-3 py-2">
                <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  <ChevronDown className="h-3.5 w-3.5 text-blue-400" />
                  Location Stack (
                  {overlapDropdown.stations.length +
                    overlapDropdown.units.length +
                    overlapDropdown.incidents.length}
                  )
                </span>
                <button
                  onClick={() => setOverlapDropdown(null)}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="max-h-72 divide-y divide-slate-800 overflow-y-auto">
                {overlapDropdown.stations.map((st) => (
                  <div key={`st-${st.id}`} className="bg-slate-800/40 px-3 py-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span className="truncate">{st.name}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      {st.department.replace("_", " ")} •{" "}
                      {
                        units.filter(
                          (u) => u.stationId === st.id || u.station === st.name
                        ).length
                      }{" "}
                      Assigned Vehicle(s)
                    </div>
                  </div>
                ))}

                {overlapDropdown.incidents.map((inc) => (
                  <div
                    key={`inc-${inc.id}`}
                    onClick={() => {
                      setSelectedIncidentId(inc.id);
                      setOverlapDropdown(null);
                    }}
                    className="cursor-pointer bg-red-950/30 px-3 py-2 hover:bg-red-950/50"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-red-300">
                      <span className="truncate">{inc.title}</span>
                      <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[9px]">
                        {inc.priority}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      Needs: {getRequiredServices(inc).join(" + ")}
                    </div>
                  </div>
                ))}

                {overlapDropdown.units.map((u) => (
                  <div
                    key={`unit-${u.id}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-slate-800/60"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <img
                        src={u.imageUrl}
                        alt={u.plateNumber}
                        className="h-8 w-14 shrink-0 rounded border border-slate-700 bg-slate-950 object-cover"
                      />
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-slate-100">
                          {u.plateNumber}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {u.type} • {u.crewCount} Crew
                        </div>
                      </div>
                    </div>

                    {u.status === "AVAILABLE" ? (
                      <button
                        disabled={!selectedIncident || dispatchingUnitId === u.id}
                        onClick={() => handleDispatch(u)}
                        className="shrink-0 rounded bg-blue-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-blue-500 disabled:opacity-40"
                      >
                        Dispatch
                      </button>
                    ) : (
                      <span className="shrink-0 rounded bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                        {u.status}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Legend & Map Hint */}
          <div className="pointer-events-none absolute bottom-3.5 left-1/2 z-[1000] flex -translate-x-1/2 items-center gap-3 rounded-full border border-slate-700 bg-slate-900/90 px-4 py-1.5 text-[11px] text-slate-300 shadow-lg backdrop-blur">
            <span className="flex items-center gap-1 text-emerald-300">
              <HeartPulse className="h-3 w-3" /> Hospital
            </span>
            <span className="flex items-center gap-1 text-orange-300">
              <Flame className="h-3 w-3" /> Fire Dept
            </span>
            <span className="flex items-center gap-1 text-blue-300">
              <Shield className="h-3 w-3" /> Police PS
            </span>
            <span className="text-slate-500">|</span>
            <span>Click map to log manual call</span>
          </div>
        </section>

        {/* Right Sidebar: Clean Fleet Roster */}
        <section className="flex min-h-0 flex-col border-l border-slate-800 bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Hyderabad Fleet</span>
            <span className="text-blue-400">
              {selectedIncident
                ? `Needs: ${
                    selectedIncidentNeeded.unfulfilled.length > 0
                      ? selectedIncidentNeeded.unfulfilled.join("+")
                      : "All Covered"
                  }`
                : "Select Call"}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1 border-b border-slate-800 p-2">
            {(["ALL", "EMS", "FIRE", "POLICE"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setUnitFilter(tab)}
                className={`rounded-md py-1 text-[11px] font-bold transition ${
                  unitFilter === tab
                    ? "border border-slate-700 bg-slate-800 text-slate-100"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
            {sortedUnits.map((unit) => {
              const [curLat, curLng] = simulatedCoords[unit.id] ?? [unit.lat, unit.lng];
              const isReturning = Boolean(activeRoutes[unit.id]?.isReturning);
              const distKm = selectedIncident
                ? haversineKm(curLat, curLng, selectedIncident.lat, selectedIncident.lng)
                : null;
              const isPrimaryMatch =
                selectedIncident &&
                unit.status === "AVAILABLE" &&
                selectedIncidentNeeded.unfulfilled.includes(unit.type);
              const isSecondaryMatch =
                selectedIncident &&
                unit.status === "AVAILABLE" &&
                !isPrimaryMatch &&
                selectedIncidentNeeded.all.includes(unit.type);

              const typeBadge =
                unit.type === "EMS"
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  : unit.type === "FIRE"
                  ? "bg-orange-500/15 text-orange-300 border-orange-500/30"
                  : "bg-blue-500/15 text-blue-300 border-blue-500/30";

              return (
                <div
                  key={unit.id}
                  onClick={() => panToCoordinates(curLat, curLng)}
                  className={`cursor-pointer rounded-xl border p-2.5 transition ${
                    isPrimaryMatch
                      ? "border-blue-500/70 bg-blue-950/35"
                      : isSecondaryMatch
                      ? "border-slate-700 bg-slate-800/80"
                      : "border-slate-800 bg-slate-800/50 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <img
                      src={unit.imageUrl}
                      alt={unit.plateNumber}
                      className="h-11 w-18 shrink-0 rounded-lg border border-slate-700 bg-slate-950 object-cover"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-extrabold ${typeBadge}`}
                          >
                            {unit.type}
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-100">
                            {unit.plateNumber}
                          </span>
                          {isReturning ? (
                            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                              RTB
                            </span>
                          ) : (
                            isPrimaryMatch && (
                              <span className="rounded bg-blue-500/25 px-1.5 py-0.5 text-[9px] font-bold text-blue-300">
                                NEEDED
                              </span>
                            )
                          )}
                        </div>

                        {unit.status === "AVAILABLE" ? (
                          <button
                            disabled={!selectedIncident || dispatchingUnitId === unit.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDispatch(unit);
                            }}
                            className="shrink-0 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {dispatchingUnitId === unit.id ? "..." : "Dispatch"}
                          </button>
                        ) : (
                          <span className="shrink-0 rounded-md bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                            {unit.status}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-300">
                        <span className="font-semibold text-blue-300">
                          {distKm !== null ? `${distKm.toFixed(1)} km` : "-- km"}
                        </span>
                        <span className="flex items-center gap-1 text-slate-300">
                          <Users className="h-3 w-3 text-slate-400" />
                          {unit.crewCount}
                        </span>
                        <span className="flex min-w-0 items-center gap-1 truncate text-slate-400">
                          <Wrench className="h-3 w-3 shrink-0 text-slate-500" />
                          <span className="truncate">{unit.equipment}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Radio Audit Log */}
          <div className="flex h-44 shrink-0 flex-col border-t border-slate-800 bg-slate-950">
            <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span>Tactical Radio Log</span>
              <span>CAD FEED</span>
            </div>
            <div className="flex-1 space-y-1.5 overflow-y-auto px-3 py-2 font-mono text-[11px]">
              {logs.map((log) => (
                <div key={log.id} className="leading-snug text-slate-300">
                  <span className="mr-1.5 text-slate-500">
                    {new Date(log.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                  {log.message}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Manual Call Intake Modal */}
      {isModalOpen && (
        <div
          onClick={() => setIsModalOpen(false)}
          className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-md flex-col gap-3.5 rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <strong className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <Plus className="h-4 w-4 text-blue-400" />
                Manual 112 Call Intake
              </strong>
              <button
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1 text-slate-300 hover:bg-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">
                Hyderabad Location
              </label>
              {customCoords ? (
                <div className="rounded-lg border border-blue-500/60 bg-slate-800 px-3 py-2 text-xs text-blue-200">
                  Map Pin Selected: {customCoords.lat}, {customCoords.lng}
                </div>
              ) : (
                <select
                  value={selectedZoneIdx}
                  onChange={(e) => setSelectedZoneIdx(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {HYDERABAD_ZONES.map((z, idx) => (
                    <option key={z.name} value={idx}>
                      {z.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">
                Caller Report / Emergency Details
              </label>
              <textarea
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="Enter caller description (e.g., building fire on 3rd floor with 4 people trapped)..."
                className="min-h-[92px] w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                disabled={submittingCall || !transcript.trim()}
                onClick={handleManualIntake}
                className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submittingCall ? "Logging Call..." : "Log Emergency Call"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
