# Urban Micro-Parking Network

**Geospatial Intelligence for Smart Urban Mobility**  
*Find Parking. Reduce Traffic. Optimize Cities.*

Built for **Problem #3: Integrated Urban Management and Geospatial Monitoring**, focusing specifically on traffic movement (reducing parking-search congestion), geospatial monitoring, and urban parking-resource planning.

---

## Core Modules

1. **Landing Page (`/`)**: Interactive Leaflet city map preview with live heatmap & zone overlays, problem→solution cards, 5-step workflow, stakeholder benefits, and architecture overview.
2. **Driver Dashboard (`/driver`)**: Real-time parking map, optional GPS location detection, destination picker, vehicle category toggle (2W / 4W), distance/price/availability filters, weighted scoring recommendations with plain-language explanations, alternative recommendations when full, booking flow, privacy-safe QR parking pass (`qrcode.react`), cash-on-site settlement, booking history, and external navigation links.
3. **Parking Host Portal (`/host`)**: Register parking properties via interactive map pin placement, manage open/closed status, live KPI cards, incoming booking queue, **browser-based QR scanner (`html5-qrcode`)** with image-upload and manual booking-code verification fallback, atomic check-in/check-out lifecycle separating `reserved` vs `occupied` slots, cash payment confirmation, and daily/weekly/monthly revenue & session charts.
4. **Municipal Authority Control Center (`/municipal`)**: Unified geospatial command view with 8 city KPIs, 6 independently toggleable map layers (parking locations, occupancy rings, demand heatmap computed from actual records/coordinates, GeoJSON monitoring zones, citizen-reported incidents, and optional demonstration government land boundaries), interactive Recharts analytics, **explainable statistical demand forecasting** (no paid AI APIs; returns an explicit insufficient-data state when observations < 3), and rule-based municipal planning recommendations with supporting stats and source labels.
5. **Citizen Incident Reporting (`/reports`)**: Geotagged reporting for unauthorized parking, obstructions, facility unavailability, and incorrect information with optional photo attachment, map pinning, status filtering, and municipal resolution actions.

---

## Running Locally

```bash
npm install
npm run dev
```

### Demo Mode vs Live Firebase

- **Zero-config Demo Mode**: Out of the box (without `.env`), the platform runs using realistic, clearly labeled demonstration data for Bengaluru Central Corridor persisted in `localStorage`. Changes sync across all dashboards immediately, and you can reset demo data anytime from the top navbar.
- **Live Firebase Mode**: Copy `.env.example` to `.env` and populate your Firebase Web App credentials (`VITE_FIREBASE_*`). Firestore real-time `onSnapshot` listeners, atomic `runTransaction` updates, and Firebase Auth automatically activate.

---

## Security & Privacy Highlights

- Public QR passes contain **only** an opaque token (`bookingId`, `bookingCode`, `spotId`, `v: 1`) — never driver name, phone number, email, or payment details.
- Atomic capacity tracking keeps `reserved` and `occupied` counts strictly separate to prevent overbooking, duplicate entry, or duplicate exit.
- Firestore security rules and composite indexes are provided in `firestore.rules` and `firestore.indexes.json`.

---

## Build & Deploy (Firebase Hosting)

```bash
npm run typecheck
npm run build
firebase deploy
```

## Technology Stack

React • TypeScript • Tailwind CSS v4 • Leaflet.js • OpenStreetMap • leaflet.heat • Recharts • Firebase Auth & Cloud Firestore • qrcode.react • html5-qrcode • Lucide React
