# DispatchX — Hyderabad 112 AI-Assisted CAD System



**DispatchX** is a full-stack Computer-Aided Dispatch (CAD) command center and emergency response simulator built for Greater Hyderabad's 112 network. It pairs real-time spatial tracking across 22 major emergency hubs with **Google Gemini (`gemini-3.5-flash-lite`)** structured JSON triage and **OSRM** road-network routing.



**Live Deployment:** [https://dispatchx-omega.vercel.app](https://dispatchx-omega.vercel.app)



![DispatchX Command Center Overview](./screenshots/01-command-center-overview.png)



---



## Core Features



### 1. AI Call Triage & Multi-Agency Recommendations

Incoming emergency transcripts—whether generated dynamically via **Simulate 112 Call** or entered through **Manual Call Intake**—are processed by `gemini-3.5-flash-lite` using strict JSON Schema output:

* **Calibrated Severity Classification:** Distinguishes life-threatening emergencies (`CRITICAL`), active non-lethal hazards (`HIGH`), and civic noise/prank calls (`LOW`).

* **Multi-Service Dispatch Suggestions:** Automatically identifies all required departments (`EMS`, `FIRE`, `POLICE`) and tracks fulfillment per agency as units are dispatched.

* **Tactical Action Briefings:** Generates specific operational summaries and unit-level deployment instructions tailored to each incident.



![AI Call Triage and Multi-Service Recommendations](./screenshots/02-ai-triage-and-intake.png)



### 2. Greater Hyderabad Infrastructure & Location Stack Drop-Down

* **22 Major Dispatch Hubs & 44 Vehicles:** Pre-seeded with real tertiary trauma hospitals (Osmania, Gandhi, NIMS, Apollo, Continental, Kondapur, Kamineni), TGFDRS fire stations, and zonal police stations across North, South, East, West, and Central Hyderabad.

* **Overlap Resolution Drop-Down:** Clicking any co-located station or stacked marker opens a floating **Location Stack** drop-down listing the parent office, incident details, and all parked/overlapping vehicles with one-click dispatch.



![Department Hubs and Location Stack Drop-Down](./screenshots/03-stations-and-overlap-dropdown.png)



### 3. Road-Snapped OSRM Routing & Distance-Sorted Fleet

* **Real Street Geometry:** Queries the Open Source Routing Machine (OSRM) API to plot driving routes along actual Hyderabad roads and compute realistic ETAs.

* **Smart Fleet Ranking:** Automatically sorts the 44-vehicle roster by unfulfilled agency matches and Haversine proximity to the selected incident, displaying vehicle type, Telangana registration plate, crew size, and onboard equipment.

* **Live CAD Radio Feed:** Persists an immutable audit trail of every triage event, unit dispatch, ETA, and incident resolution in PostgreSQL.



![OSRM Street Routing and Live Unit Telemetry](./screenshots/04-osrm-route-dispatch.png)



---



## System Architecture



```text

DispatchX/

├── api/                     # Vercel Serverless Functions (Node.js ESM)

│   ├── state.ts             # GET  /api/state     -> Fetches stations, units, calls, assignments & logs

│   ├── incidents.ts         # POST /api/incidents -> Gemini AI simulation & call triage

│   ├── dispatch.ts          # POST /api/dispatch  -> Locks unit & logs OSRM ETA

│   └── resolve.ts           # POST /api/resolve   -> Closes call & releases assigned units

├── db/                      # Database Layer (Neon Serverless Postgres + Drizzle ORM)

│   ├── index.ts             # HTTP connection client

│   ├── schema.ts            # Normalized tables: stations, units, incidents, assignments, incident_logs

│   └── seed.ts              # Seeds 22 Greater Hyderabad hubs & 44 emergency vehicles

├── public/vehicles/         # Custom vector illustrations for EMS, Fire & Police units

├── screenshots/             # Documentation screenshots

├── src/

│   ├── App.tsx              # 3-column CAD interface, Leaflet map & OSRM route animation

│   └── main.tsx             # React entry point

├── index.html               # Tailwind CSS Play CDN & dark map tile filter

└── drizzle.config.ts        # Drizzle Kit migration configuration

```



### Tech Stack

* **Frontend:** React 19, TypeScript, Vite, Tailwind CSS (CDN), Leaflet.js, Lucide Icons

* **Backend:** Vercel Serverless Functions (`/api/*`)

* **Database:** Neon Serverless PostgreSQL + Drizzle ORM

* **AI & Routing:** Google GenAI SDK (`gemini-3.5-flash-lite`), OpenStreetMap Tiles, OSRM Driving API



---



## Local Setup



1. **Clone the repository and install dependencies:**

   ```bash

   git clone https://github.com/JayanthK567/DispatchX.git

   cd DispatchX

   npm install

   ```



2. **Configure environment variables:**

   Create a `.env` file in the project root:

   ```env

   DATABASE_URL="postgresql://your-neon-pooled-connection-string"

   GEMINI_API_KEY="your-google-ai-studio-api-key"

   ```



3. **Push the PostgreSQL schema and seed Hyderabad hubs:**

   ```bash

   npx drizzle-kit push

   npx tsx db/seed.ts

   ```



4. **Run the unified frontend and serverless backend:**

   ```bash

   npx vercel dev

   ```

   Open `http://localhost:3000` in your browser.
