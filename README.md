# Intelligent Emergency Vehicle Dispatch System (IEVDS)

A full-stack emergency operations platform that intelligently determines what resources an incident requires, finds nearby suitable vehicles using a **KD-Tree**, routes them with **A\*** over a live road graph, ranks candidates using configurable dispatch scoring, **explains** its recommendation, lets the dispatcher confirm or override it, tracks vehicles in real time, and **re-routes** them when road conditions change.

> **The closest vehicle is not always the best vehicle.** For a critical cardiac call, a slightly farther ALS ambulance can outrank a nearer BLS vehicle — and IEVDS shows exactly why.

---

## 🚨 Features

### Intelligent Incident & Dispatch Management

- Incident intake with automatic priority, vehicle-type, and capability requirements
- Dispatcher override with recorded reason
- Multi-vehicle incidents
  - Example: building fire → 2 fire trucks + ambulance + rescue vehicle
- Intelligent vehicle recommendation using multiple operational factors
- Dispatcher confirmation or manual override
- Complete incident lifecycle from creation to resolution

### Spatial Search & Routing

- **KD-Tree spatial index** for emergency vehicle discovery
- Supports:
  - Insert
  - Remove
  - Update
  - Nearest-neighbor search
  - K-nearest search
  - Radius search
- KD-Tree remains synchronized with vehicle positions
- **A\*** and **Dijkstra** routing over a PostgreSQL-backed road graph
- Traffic levels affecting route cost
- Blocked roads dynamically removed from future routes
- Real-time rerouting when road conditions change

### Explainable Dispatch Scoring

Dispatch recommendations use configurable scoring weights stored in the database.

Default scoring:

| Factor | Weight |
|---|---:|
| Distance | 30% |
| ETA | 35% |
| Capability | 20% |
| Traffic | 10% |
| Workload | 5% |

The system provides a factor-by-factor explanation instead of returning a black-box recommendation.

Example:

```text
Distance:    0.16
ETA:         0.23
Capability:  0.00
Traffic:     0.03
Workload:    0.00
-------------------
Total Score: 0.42
```

### Vehicle Operations

- Vehicle state machine with invalid-transition protection
- Atomic vehicle claiming to prevent double dispatch
- Real-time vehicle tracking
- Vehicle availability management
- Dispatch cancellation and resource release
- Arrival and return workflows
- Real-time status updates through Socket.IO

Typical lifecycle:

```text
AVAILABLE
    ↓
DISPATCHED
    ↓
EN_ROUTE
    ↓
ARRIVED
    ↓
RETURNING
    ↓
AVAILABLE
```

### Real-Time Operations

- Socket.IO-based real-time communication
- Live vehicle movement
- Dispatch updates
- Reroute alerts
- Notifications
- Live operational map
- Dynamic road-state changes

### Authentication & Administration

- JWT authentication
- bcrypt password hashing
- Role-based access control
- Roles:
  - Admin
  - Dispatcher
  - Driver
  - Viewer
- Audit log with:
  - Search
  - Filtering
  - Pagination
- Persistent operational event history

### Analytics

The analytics dashboard provides:

- Average response time
- Median response time
- Minimum response time
- Maximum response time
- Average dispatch time
- Vehicle utilization
- Incidents per hour
- Incidents per day
- Incidents by type
- Incidents by priority
- Incidents by station
- Dispatch performance by vehicle type
- Response-time trends
- Dispatch success rate

### Simulation & Demo

- Simulation engine
- 19-step narrated end-to-end demonstration
- Configurable simulation speed
- Automatic incident generation
- Automatic dispatch recommendations
- Dark and light themes

---

# 🏗️ Architecture

```text
┌──────────────────────────────────────────────────────────────┐
│                    React + TypeScript                        │
│                         Vite                                 │
│                                                              │
│ Dashboard · Live Map · Dispatch · Incidents · Vehicles      │
│ Analytics · Driver Portal · Admin · Settings                │
└──────────────────────────────┬───────────────────────────────┘
                               │
                    REST API / Socket.IO
                               │
┌──────────────────────────────▼───────────────────────────────┐
│                    Node.js + Express                         │
│                                                              │
│ Routes → Controllers → Services → Repositories → Prisma     │
│                                                              │
│ Authentication · Incidents · Dispatch · Vehicles · Analytics│
│ Audit Logging · Simulation · Routing                         │
└───────────────┬──────────────────────────────┬───────────────┘
                │                              │
        ┌───────▼────────┐             ┌───────▼────────┐
        │   Algorithms   │             │    Socket.IO   │
        │                │             │                │
        │ KD-Tree        │             │ Real-Time      │
        │ Graph          │             │ Communication  │
        │ A*             │             └────────────────┘
        │ Dijkstra       │
        │ DispatchEngine │
        └───────┬────────┘
                │
        ┌───────▼────────┐
        │   PostgreSQL   │
        │                │
        │ Prisma ORM     │
        └────────────────┘
```

Detailed architecture:

[`docs/architecture.md`](docs/architecture.md)

---

# 🔄 Dispatch Pipeline

```text
Incident
   ↓
Priority + Resource Requirements
   ↓
KD-Tree K-Nearest Search
   ↓
Vehicle Type + Status Filtering
   ↓
Capability Filtering
   ↓
A* Route per Candidate
   ↓
ETA Calculation
   ↓
Weighted Dispatch Score
   ↓
Ranked Recommendation + Explanation
   ↓
Dispatcher Confirms / Overrides
   ↓
DISPATCHED
   ↓
EN_ROUTE
   ↓
Live Vehicle Tracking
   ↓
Road Condition Changes
   ↓
Dynamic Rerouting
   ↓
ARRIVED
   ↓
Incident Resolved
   ↓
Response Time Recorded
   ↓
Analytics + Audit Log
```

---

# 🧠 Algorithms

| Algorithm | Complexity | Notes |
|---|---|---|
| KD-Tree nearest / k-NN | Average O(log n), worst O(n) | Lazy deletion + periodic balanced rebuild |
| Dijkstra | O((V + E) log V) | Binary heap implementation |
| A\* | Depends on graph and heuristic | Admissible, consistent heuristic; generally expands fewer nodes than Dijkstra |
| Candidate ranking | O(k log k) | k = candidates after KD-Tree filtering |

The routing system operates on a PostgreSQL-backed road graph with traffic-adjusted edge costs and blocked-road handling.

Detailed algorithm documentation:

[`docs/algorithms.md`](docs/algorithms.md)

---

# 🛠️ Technology Stack

### Frontend

- React
- TypeScript
- Vite
- TanStack Query
- Zustand
- Tailwind CSS
- Leaflet
- React-Leaflet
- Recharts
- Socket.IO Client

### Backend

- Node.js
- Express
- TypeScript
- Prisma
- PostgreSQL
- Zod
- JWT
- bcryptjs
- Socket.IO

### Testing

- Jest
- Supertest
- Vitest
- React Testing Library

### DevOps

- Docker
- Docker Compose

---

# 📁 Project Structure

```text
intelligent-emergency-vehicle-dispatch-system/
│
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── seed.ts
│   │
│   ├── src/
│   ├── tests/
│   │   ├── integration/
│   │   └── unit/
│   │
│   ├── .dockerignore
│   ├── Dockerfile
│   ├── jest.config.js
│   ├── package.json
│   └── tsconfig.json
│
├── database/
├── docker/
├── docs/
├── frontend/
├── screenshots/
│
├── .env.example
├── .gitignore
├── docker-compose.yml
├── LICENSE
└── README.md
```

---

# 🚀 Quick Start

## Prerequisites

- Node.js 18+
- npm
- Docker Desktop
- Git

---

## Docker — Recommended

Clone the repository:

```bash
git clone https://github.com/risa6396/intelligent-emergency-vehicle-dispatch-system.git

cd intelligent-emergency-vehicle-dispatch-system
```

Create the environment file:

```bash
cp .env.example .env
```

For Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Configure the required environment variables, including:

```text
POSTGRES_PASSWORD
JWT_SECRET
SEED_PASSWORD
```

Then start the complete system:

```bash
docker compose up --build
```

The Docker environment starts:

```text
Frontend
Backend
PostgreSQL
```

Open:

```text
http://localhost:8080
```

Backend API:

```text
http://localhost:4000
```

Detailed setup instructions:

- [`docs/setup.md`](docs/setup.md)
- [`docs/database.md`](docs/database.md)

---

# 👤 Demo Accounts

The seeded development environment includes:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@ievds.local` | Value of `SEED_PASSWORD` |
| Dispatcher | `dispatcher1@ievds.local` | Value of `SEED_PASSWORD` |
| Driver | `driver1@ievds.local` | Value of `SEED_PASSWORD` |

> These credentials are intended for the local seeded development environment. Use a different password before any shared or production deployment.

After signing in, the **Demo** workflow can be used to run the narrated end-to-end simulation.

---

# 🧪 Testing & Build Verification

The project has been verified locally using the Dockerized development environment.

## Backend

```bash
cd backend
npm install
npm test
```

Verified result:

```text
Test Suites: 4 passed, 4 total
Tests:       40 passed, 40 total
```

Backend test coverage includes:

- KD-Tree
- Routing
- Dispatch engine
- API integration
- Authentication/authorization paths
- Vehicle/dispatch behavior

Backend production build:

```bash
npm run build
```

**Result: Passed**

Prisma Client generation and TypeScript compilation completed successfully.

---

## Frontend

```bash
cd frontend
npm install
npm test
```

Verified result:

```text
Test Files: 1 passed
Tests:      9 passed
```

Frontend production build:

```bash
npm run build
```

**Result: Passed**

TypeScript compilation and Vite production bundling completed successfully.

---

# 🐳 Docker Verification

The complete Docker Compose environment was successfully built and started.

Verified:

```text
PostgreSQL       → Healthy
Backend          → Running
Frontend         → Running
Prisma           → Database in sync
Seed             → Successful
Socket.IO        → Real-time communication verified
```

The development database was successfully seeded with:

```text
10 users
5 stations
20 vehicles
30 road nodes
50 road segments
20 incidents
```

---

# ✅ End-to-End Verification

The core operational workflow has been manually verified in the running Docker environment.

### Verified workflow

```text
Authentication
      ↓
Incident Creation
      ↓
KD-Tree Vehicle Search
      ↓
Capability Filtering
      ↓
A* Route Calculation
      ↓
Dispatch Scoring
      ↓
Explainable Recommendation
      ↓
Vehicle Dispatch
      ↓
Live Map Update
      ↓
Real-Time Vehicle Movement
      ↓
Vehicle Arrival
      ↓
Incident Resolution
      ↓
Dispatch Cancellation
      ↓
Vehicle Resource Release
      ↓
Analytics
      ↓
Audit Log
```

### Verification Matrix

| Component | Status |
|---|---|
| Authentication | ✅ Verified |
| Role-based access | ✅ Verified |
| Incident creation | ✅ Verified |
| Incident persistence | ✅ Verified |
| KD-Tree search | ✅ Verified |
| A\* routing | ✅ Verified |
| Dispatch scoring | ✅ Verified |
| Explainable recommendations | ✅ Verified |
| Vehicle dispatch | ✅ Verified |
| Live Map | ✅ Verified |
| Real-time vehicle movement | ✅ Verified |
| Vehicle state transitions | ✅ Verified |
| Incident resolution | ✅ Verified |
| Vehicle resource release | ✅ Verified |
| Analytics | ✅ Verified |
| Audit logging | ✅ Verified |
| System-generated events | ✅ Verified |
| Road blocking/reopening | ✅ Verified |
| Docker deployment | ✅ Verified |
| Backend tests | ✅ 40/40 |
| Frontend tests | ✅ 9/9 |
| Production builds | ✅ Verified |

---

# 📍 Example Verified Dispatch

A high-priority accident incident was processed through the complete dispatch pipeline.

```text
Incident:        INC-1126
Type:             Accident
Priority:         High
People affected:  4
```

The dispatch engine recommended:

```text
Vehicle:          A-102
Distance:         3.8 km by road
ETA:              7 min
Score:            0.42
Status:           Available
```

The system reported:

```text
KD-Tree: 5 nearby · 5 capable · 5 routed
A* expanded 3 nodes
```

The recommendation included a factor-level scoring explanation and identified the vehicle as the closest suitable candidate under the configured scoring model.

The vehicle was then dispatched and its movement was reflected on the Live Map in real time.

After the incident was resolved:

```text
A-102 → AVAILABLE
A-107 → AVAILABLE
```

The associated dispatch cancellations, vehicle state changes, incident resolution, and system events were recorded in the audit log.

---

# 📊 Verified Analytics

The running system also produced operational analytics including:

```text
Average Response Time     9.1 min
Median Response Time      9.0 min
Fastest Response          1.4 min
Slowest Response         15.8 min
Average Dispatch Time     1.7 min
Vehicle Utilization       0.7%
Incidents per Day         3.3
Total Incidents          23
Critical Incidents        9
Dispatch Success Rate    92.3%
```

These values are from the seeded/test environment and are intended to demonstrate the analytics pipeline rather than represent real-world emergency-response performance.

---

# 📸 Screenshots

Screenshots from the verified application workflow are stored in the `screenshots/` directory.

Recommended showcase:

### Dashboard

![Dashboard](screenshots/dashboard.png)

### Incident Details & Intelligent Dispatch

![Incident Details and Dispatch Recommendation](screenshots/incident-dispatch.png)

### Live Map

![Live Map](screenshots/live-map.png)

### Incident Details

![Incident Details](screenshots/incident-details.png)

### Analytics

![Analytics](screenshots/analytics.png)

### Audit Log

![Audit Log](screenshots/audit-log.png)


---

# 🎬 Demo Workflow

The application supports a narrated 19-step end-to-end demonstration covering:

```text
Incident Creation
        ↓
Requirement Derivation
        ↓
Vehicle Discovery
        ↓
Capability Matching
        ↓
Route Calculation
        ↓
Candidate Scoring
        ↓
Recommendation
        ↓
Dispatcher Confirmation
        ↓
Dispatch
        ↓
Real-Time Tracking
        ↓
Road Closure
        ↓
Rerouting
        ↓
Arrival
        ↓
Incident Resolution
        ↓
Vehicle Recovery
        ↓
Analytics
        ↓
Audit Logging
```

More details:

[`docs/demo.md`](docs/demo.md)

---

# 📚 Documentation

Additional technical documentation:

| Document | Description |
|---|---|
| [`docs/setup.md`](docs/setup.md) | Local and Docker setup |
| [`docs/architecture.md`](docs/architecture.md) | System architecture |
| [`docs/algorithms.md`](docs/algorithms.md) | KD-Tree, routing and dispatch algorithms |
| [`docs/demo.md`](docs/demo.md) | End-to-end demonstration |
| [`docs/api.md`](docs/api.md) | REST API documentation |
| [`docs/websocket.md`](docs/websocket.md) | Socket.IO events |
| [`docs/database.md`](docs/database.md) | Database design |
| [`docs/testing.md`](docs/testing.md) | Testing strategy |

---

# ⚠️ Known Limitations & Design Choices

- The current deployment assumes a **single backend instance**. The KD-Tree and route cache are maintained in memory.
- Logout is client-side plus an audit entry using stateless JWT authentication; there is currently no refresh-token flow.
- Login rate limiting has not yet been implemented. `express-rate-limit` should be added before public deployment.
- Roads are represented using a synthetic grid around Bengaluru coordinates.
- Real OpenStreetMap road-network import is not included.
- Map tiles use the public OSM tile server. This is suitable for demonstrations but requires an appropriate tile provider and usage policy for production traffic.
- Seed passwords are controlled through `SEED_PASSWORD` and should be changed for shared deployments.
- `bcryptjs` is used instead of native `bcrypt` to avoid native build requirements in Docker.
- The current system is designed as an academic/development platform rather than a production emergency-services deployment.

---

# 🔮 Optional ML Extension

The backend includes an extension point for ML-based ETA prediction:

```text
backend/src/services/eta.service.ts
```

`EtaEstimator` can be implemented as a FastAPI + scikit-learn service that predicts response time.

The system can fall back to:

```text
RuleBasedEtaService
```

when the ML service is unavailable.

The ML implementation itself is **not part of v1**.

---

# 🔐 Production Security Considerations

Before deploying the system publicly or using it in a production environment, additional security and infrastructure hardening would be required:

- Secure secret management
- HTTPS
- Production-grade authentication/session management
- Login rate limiting
- Strong password policies
- Input validation hardening
- Secure CORS configuration
- Production database credentials
- Infrastructure monitoring
- Logging and observability
- Backup and recovery strategy
- High-availability architecture

---

# 🚀 Future Improvements

Potential extensions include:

- ML-based ETA prediction
- Historical traffic modeling
- Predictive emergency demand forecasting
- Dynamic dispatch-weight optimization
- Multi-vehicle coordinated dispatch optimization
- Real OpenStreetMap road-network integration
- Geospatial database optimization
- Advanced route alternatives
- Driver mobile application
- Cloud deployment
- Distributed backend support
- Observability and monitoring
- Automated algorithm benchmarking

---

# 📄 License

MIT License

See [`LICENSE`](LICENSE) for details.

---

## 👩‍💻 Author

**Radhika Rathore**

MCA — VIT Vellore

GitHub: [@risa6396](https://github.com/risa6396)

---

⭐ If you find the project interesting, consider giving the repository a star.