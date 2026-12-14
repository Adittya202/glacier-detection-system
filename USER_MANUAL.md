# GMEWS — Complete User Manual & System Operations Guide

**Platform:** Glacier Monitoring & Early Warning System (**GMEWS v2.8 EO**)  
**Developed By:** **Team Poco** (*Adittya Dey — Team Leader, Takib Al Hasan — Developer, Abrar Kamal Toha — Researcher, Jannatul Mehzabin Suchinta — Presenter*)  
**Showcase:** AI Congress Presentation  
**Live Deployment:** https://glacier-detection-system-lac.vercel.app/  
**Live Pitch & Technical Dossier:** https://glacier-detection-system-lac.vercel.app/docs  

---

## 1. Main Target & Core Mission

### Why GMEWS Exists
High-altitude glaciers across the Karakoram and Himalayas are retreating, surging, and forming unstable moraine-dammed and subglacial lakes. Sudden **Glacial Lake Outburst Floods (GLOFs)** can release tens of millions of cubic meters of water and debris downstream within minutes. While NASA satellites continuously collect Earth observation data, raw satellite scenes require specialized GIS tooling to interpret.

**GMEWS bridges the gap between raw satellite observations and actionable early warnings.** It transforms freely accessible NASA Earth observation datasets into:
1. Authentic **2024–2026 NASA GeoTIFF (`HLSL30 v2.0`) & HDF5 (`ICESat-2 ATL06 V007`) derived measurements** with full SHA-256 file traceability, Fmask cross-validation, and explicit uncertainty separation, alongside clearly labeled **synthetic/unverified 2017–2024 reference charts**.
2. Automated **spectral boundary measurements** using **NDSI** `(Green - SWIR1) / (Green + SWIR1)` for bounding-box snow/ice and **McFeeters NDWI** `(Green - NIR) / (Green + NIR)` for open water (explicitly distinguished from Xu MNDWI, which uses Green & SWIR1 and confuses snow/ice with water), paired with **ICESat-2 ATL06** laser altimetry transects.
3. Standardized **4-tier provisional risk evaluations** (`Normal`, `Watch`, `Warning`, `Critical`) with **human-in-the-loop expert verification** so disaster management authorities receive transparent decision support rather than automated evacuations.
4. Interactive **experimental 1D GLOF scenario simulations** (Froehlich 2008 + Manning-Strickler) for sensitivity analysis across downstream valleys (not validated for operational evacuation guarantees).

### Primary Geographic Focus: Siachen Glacier
- **Primary Target:** **Siachen Glacier** (`35.42° N, 77.10° E`, Bounding Box `76.75, 35.15, 77.45, 35.75`, Eastern Karakoram — 76 km central trunk from Indira Col at 5,753 m ASL down to the Nubra Valley snout at 3,620 m ASL).
- **Monitored Sub-Basin Sites:**
  1. **Teram Shehr Subglacial Basin (`GL-SIACHEN-04`)** — `35.480° N, 77.180° E` (`Critical` tier: `+42.0%` 6-month lake volume expansion, `-2.8 m` ICESat-2 surface deficit).
  2. **Siachen Glacier Central Trunk (`SM-01`)** — `35.420° N, 77.100° E` (`Warning` tier: `712 km²` ice area, `-1.85 m/yr` thinning, active transverse crevasse zone).
  3. **Saltoro Hanging Wall Serac (`SR-08`)** — `35.380° N, 76.980° E` (`Warning` tier: `420,000 m³` hanging ice mass with detachment creep).
  4. **Nubra Valley Outflow Snout (`NB-02`)** — `35.180° N, 77.220° E` (`Watch` tier: `142 m³/s` seasonal meltwater discharge into Upper Shyok).
- **Downstream Vulnerable Settlements Modeled:** Warshi Outpost, Panamik Village, Tegar Bridge Point, and Nubra–Shyok Confluence.
- **Himalayan Reference Glaciers (Expansion Benchmarks):**
  - *Imja Glacier & Imja Tsho* (Khumbu, Nepal — `Critical` benchmark)
  - *Trakarding Glacier & Tsho Rolpa* (Rolwaling, Nepal — `Warning` benchmark)
  - *Gangotri Glacier* (Garhwal Himalaya, India — `Watch` benchmark)
  - *Baltoro Glacier* (Central Karakoram — `Normal` stability benchmark)

---

## 2. Global Interface & Navigation Controls

Every screen in GMEWS shares the persistent Mission Control shell:

1. **Collapsible Left Sidebar**
   - Click the menu icon at the top of the left drawer to collapse (`64px` icon-only mode with hover tooltips) or expand (`256px` full labels + status badges).
   - Displays live **NASA CMR API** status from `/api/system-status` (real Siachen granule counts + latest acquisition date) and quick links to **NASA Sources & Auth** (`/data-sources`) and **System Documentation & Pitch** (`/docs`).
2. **Top Tactical Header**
   - **Interactive Region Selector:** Switch between Siachen Basin (`35.42° N, 77.10° E`) and the 4 verified Himalayan reference glaciers (`Imja`, `Trakarding`, `Gangotri`, `Baltoro`) to inspect their live NASA CMR granules.
   - **Global Command Search (`⌘K` / `Ctrl+K`):** Search in real time across **all 13 cataloged glaciers**, **provisional alerts**, **verified NASA datasets**, and **platform workspaces**.
   - **Live CMR & Alert Pills:** Shows real NASA CMR probe status (`LIVE`/`CACHED`/`OFFLINE`), a clickable **`Critical Tier`** badge (jumps to `/alerts`), and a ticking **UTC Clock**.

---

## 3. Feature-by-Feature Workspace Manual

### 3.1 Overview / Mission Control (`/`)
The primary situational-awareness screen for operators.
- **Interactive Siachen Basin Map:** Click-and-drag to pan, scroll wheel to zoom (`0.75x – 3.5x`), or click **Reset View**.
- **Layer Shader Controls:** Switch the map canvas between `SAR Coherence`, `Optical RGB`, `Elevation DEM`, and `Thermal IR`, and toggle **Flow Vectors** (`Vectors`) and **Subglacial Melt Masks** (`Basins`) on or off.
- **Interactive Site Pins & Floating HUD:** Click any map pin (*Teram Shehr*, *Siachen Trunk*, *Saltoro Hanging Wall*, *Nubra Snout*) to pan/zoom to that sector and inspect its unified risk badge (`Critical`, `Warning`, `Watch`, `Normal`), storage volume, and ICESat-2/InSAR displacement, with one-click deep links to **Investigate Site** (`/investigate`) and **GLOF Sim** (`/glof-modeling`).
- **Epoch Timeline Scrubber:** Drag the timeline slider (`Jan 2024 – Sep 2026`), press **Play/Pause** for automated epoch playback, or toggle **Compare (`T-12 Mo` / `Baseline '20`)**.
- **Environmental Advisories & Live NASA CMR Pass Feed:** Filter active provisional advisories by tier (`All`, `Critical`, `Warning`, `Watch`) and inspect live NASA CMR granule metadata (`HLSL30`, `ATL06`, `MOD10A1`) with honest acquisition timestamps and retrieval status (`LIVE` / `CACHED` / `UNAVAILABLE`). No simulated real-time telemetry is generated.

---

### 3.2 Surveillance Hub (`/dashboard`)
Executive analytics and KPI command view alongside the basin map.
- **4 Honest Top KPI Cards (Backed by `/api/system-status` and `lib/gmews-data.ts`):**
  1. *Cataloged Glacier Assets* (`13 Sites`, Siachen + 4 Reference Basins) — click to toggle schematic flow vectors.
  2. *NASA CMR Granules (Siachen)* — live verified 2024–2026 count across `HLSL30`, `ATL06`, and `MOD10A1` with `LIVE`/`CACHED` status badge.
  3. *Highest Provisional Tier* (`CRITICAL • PROVISIONAL`) — click to focus on Teram Shehr.
  4. *Latest Satellite Acquisition* — authentic latest pass date from NASA CMR (click to re-probe `/api/system-status`).
- **Synchronized Geospatial Map, Dynamic Provisional Alert Cards, and Live NASA CMR Granule Feed.**

---

### 3.3 Investigation Workspace (`/investigate`)
Deep-dive geospatial inspection and before/after change-detection workbench.
- **Directly Draggable Before/After Split Comparison:**
  - Drag the vertical emerald divider handle (`< >`) directly left or right across the satellite viewport to compare two historical epochs visually.
  - Choose any **Before** and **After** 6-month snapshot (`Jan 2017` through `Jul 2026`) in the top comparison bar to see real-time calculated **`ΔArea (km²)`**, **`ΔLake (km²)`**, and **`ΔElev (m)`**.
  - Toggle **`NDSI`** (snow/ice boundary polygon) and **`NDWI`** (proglacial lake polygon) vector overlays independently on the split view.
- **Top Spectral Mode Toolbar:** Switch between `NDSI Snow`, `NDWI Lake`, `SAR Coherence`, `True Color`, `Elevation DEM`, and `Thermal IR`.
- **76 km Transect Distance Measurement Tool:** Click the ruler icon (`Measure`), then click any two points on the glacier canvas to calculate ground distance in meters or kilometers.
- **Collapsible Left Drawer (Geospatial Layers):** Toggle visibility and adjust `0–100%` opacity sliders for *Siachen 76 km Spine*, *Transverse Crevasse Fields*, *Teram Shehr Tributary Flow*, and *ICESat-2 Laser Tracks*.
- **Collapsible Right Drawer (Hazard Triage Queue):** Filter 5 Karakoram targets by severity (`All`, `Crit`, `Warn`, `Watch`) and click any target to fly to its coordinates and open its structural diagnostics card.
- **Bottom Multi-Speed Scrubber:** Automated timeline playback with `1x`, `4x`, and `12x` speed multipliers and milestone markers (*Oct 2021 Surge*, *Jun 2024 Crevasse Breach*, *Sep 2026 Live*).

---

### 3.4 GLOF Experimental Scenario Simulator (`/glof-modeling`)
1D empirical dam-break sensitivity simulator (explicitly labeled **Experimental Scenario Simulator — Not Validated for Civil Evacuation Timing**).
- **Empirical Physics Core (`lib/scientific-models.ts`):**
  - **Froehlich (2008) Breach Peak Discharge & Formation Time:** Dynamically computes peak outflow ($Q_p$), breach formation time ($t_f$), and a 270-minute volume-conserving hydrograph $Q(t)$ from Breach Width, Water Head ($h_w$), Impulse Wave, and Impounded Volume ($V_w$).
  - **Manning-Strickler 1D Channel Routing:** Dynamically recalculates flood velocity ($V$), peak water depth, attenuated discharge, and wave arrival times across all 5 Nubra–Shyok nodes whenever any slider (including Manning roughness $n$) moves.
- **Scenario Presets, Dynamic SVG Hydrograph & JSON Export:** Export full scenario inputs, outputs, and documented simplifications as JSON.

---

### 3.5 Glaciers & Lakes Explorer (`/glaciers`)
Searchable inventory of Eastern Karakoram sectors and Himalayan reference glaciers.
- **13 Cataloged Assets:** Covers *Main Siachen Trunk*, *Teram Shehr*, *Saltoro Flank*, *Nubra Basin*, *Shyok Confluence*, and *Himalayan Reference* glaciers (*Imja*, *Tsho Rolpa*, *Gangotri*, *Baltoro*).
- **Search, Sector & 4-Tier Risk Filtering:** Filter dynamically by keyword, sector chip, or unified risk tier (`All`, `Critical`, `Warning`, `Watch`, `Normal`).
- **Grid View & Sortable Dense Table View:** Switch between visual cards and a multi-column sortable table (sort ascending/descending by Name, Sector, Area $\text{km}^2$, Ice Volume $\text{km}^3$, Velocity $\text{cm/d}$, or Mean Elevation $\text{m}$).
- **Analytical Detail Drawer:** Clicking any glacier opens a slide-out side panel showing Moraine Dam Integrity (`0–100%` bar), dynamic trend (*Surging / Accelerating / Retreating / Stable*), linear length, scientific assessment, and direct links to `/investigate` and `/glof-modeling`.

---

### 3.6 NASA Observations & Spectral Inspector (`/observations`)
Multi-sensor NASA CMR satellite scene browser and spectral index reference.
- **Standardized NASA Dataset Filters:** Query live NASA CMR granules for **`Landsat 8`**, **`Landsat 9`**, **`Landsat 8/9` (`HLSL30 v2.0`)**, **`ICESat-2` (`ATL06` / `ATL08`)**, and **`MODIS` (`MOD10A1` / `MYD10A1` / `MOD09GA`)** with region presets or custom bounding boxes.
- **5-Mode Visual Preview Switcher:** Inspect public NASA browse JPEGs with **`RGB`**, **`FCC`**, **`NDSI`**, **`NDWI` (McFeeters)**, and **`NIR/SWIR`** contrast previews. Note: browser contrast filters are visual previews only; quantitative pixel-level `.tif` calculations are executed by `scripts/process-nasa-siachen.mjs` and displayed on `/time-series`.
- **Spectral Index Reference Card:** Documents exact verified band formulas:
  - **NDSI (Hall et al., 1995):** `(Green - SWIR1) / (Green + SWIR1)` (`(B03 - B06) / (B03 + B06)`), threshold `NDSI > 0.40 & NIR (B05) > 0.11`.
  - **McFeeters NDWI (1996):** `(Green - NIR) / (Green + NIR)` (`(B03 - B05) / (B03 + B05)`), threshold `NDWI > 0.30 & NDSI <= 0.40 & SWIR1 (B06) < 0.10`. Explicitly distinguished from **Xu (2006) MNDWI** (`(Green - SWIR1) / (Green + SWIR1)`), which shares bands with NDSI and misclassifies snow/ice as water.
- **Radiometric & Viewport Controls:** Adjust **Brightness (`50–150%`)**, **Contrast (`50–150%`)**, **Coordinate Grid (`grid_4x4`)**, pan, zoom, and server-side protected download status probing.

---

### 3.7 Automated Risk Assessment & Expert Verification (`/alerts`)
Transparent multi-indicator warning engine and human-in-the-loop sign-off console.
- **Multi-Tier Warning Framework Banner:** Side-by-side breakdown of all 4 tiers and their exact quantitative thresholds:
  - **Normal (Green):** Lake `< 5%` (6m) • Retreat `< 10 m/yr` • ICESat-2 thinning `< 0.5 m/yr`
  - **Watch (Blue):** Lake `5% – 15%` • Retreat `10 – 25 m/yr` • ICESat-2 thinning `0.5 – 1.5 m/yr`
  - **Warning (Amber):** Lake `15% – 30%` • Retreat `25 – 50 m/yr` • ICESat-2 thinning `1.5 – 2.5 m/yr`
  - **Critical (Red):** Lake `> 30%` • Retreat `> 50 m/yr` • ICESat-2 thinning `> 2.5 m/yr`
- **Automated Threshold Evaluator & What-If Simulator:**
  - Select any monitored Siachen site to inspect its 3 environmental indicators, measured values, progress bars, and exact escalation rules triggered.
  - Toggle **Test Thresholds (What-If)** to unlock interactive sliders for Lake Expansion (`%`), Terminus Retreat (`m/yr`), and ICESat-2 Thinning (`m/yr`) and watch the risk engine recalculate the warning tier live.
- **Human-in-the-Loop Expert Verification Panel:**
  - Enforces GMEWS's core policy: *satellite alerts support specialist verification and disaster preparedness rather than triggering automatic evacuations*.
  - Authorities and glaciologists can click **Mark Verified by Glaciologist**, **Request High-Res Tasking**, or submit notes via **Log Field Advisory Note**.
  - All verification badges and timestamped audit log entries persist across page reloads in `localStorage` (`gmews_expert_verification_v1`).

---

### 3.8 Historical Time-Series & Authentic NASA Derived Measurements (`/time-series`)
Separates authentic 2024–2026 processed NASA observations from synthetic/unverified 2017–2024 demonstration series:
- **Authentic 2024–2026 NASA GeoTIFF & HDF5 Section (`GET /api/nasa-derived`):**
  - Displays 6 semi-annual **HLSL30 v2.0** (`C2021957657-LPCLOUD`) composites masked to exact WGS84 Siachen bbox pixel centers (`4,230.89 km²` on 30 m `EPSG:32643` UTM43N), masked for **Fmask bits 0–3** (cirrus, cloud, adjacent, shadow), with **BBox Snow/Ice Area** (explicitly labeled as NOT glacier polygon area and NOT mass balance), **Fmask Bit 4/5 cross-validation agreement & IoU**, **McFeeters NDWI open water area**, and expandable **SHA-256 source file checksums**.
  - Displays 4 **ICESat-2 ATL06 V007** (`C3564876127-NSIDC_CPRD`) HDF5 transects with explicit separation of **Spatial Standard Deviation (`stdDevHeightM`, ~600–900 m)**, **Per-Segment Photon-Fitting RMS (`h_li_sigma`, ~0.25–0.45 m)**, and **Vertical Geolocation Error (`sigma_geo_h`)**. Elevation thinning rates (`dh/dt`) remain deliberately **DISABLED** until co-registered against a reference DEM (e.g., NASADEM / Copernicus GLO-30).
- **Clearly Labeled Synthetic / Unverified Historical Reference Charts (`2017–2024`):**
  - Marked with explicit `SYNTHETIC` / `UNVERIFIED` provenance banners (2025–2026 historical slots explicitly marked unavailable rather than extrapolated).
- **Live NASA Earthdata CMR Subsetting Panel:**
  - Select a region preset (*Siachen*, *Imja*, *Trakarding*, *Gangotri*, *Baltoro*) or enter any custom **Bounding Box (`W,S,E,N`)**, **Dataset**, and **Start / End Date**. Clicking **Query NASA CMR** calls `/api/nasa-search` directly against `cmr.earthdata.nasa.gov` (returns real error/empty state if NASA is unavailable — never fabricates granules).

---

### 3.9 Pipeline Jobs (`/pipeline`)
Operational status of the 6-month automated ingestion workflow.
- Displays ingestion cadence (`Jan 15 & Jul 15`), stored snapshot count (`20 Epochs`), last verification timestamp, and stage-by-stage execution logs (*NASA CMR Discovery → NDSI/NDWI Extraction → ICESat-2 Alignment → 4-Tier Risk Evaluation*).
- **Run Sync Verification Button:** Executes a live request against `GET /api/observations?glacierId=siachen` to verify backend snapshot integrity.

---

### 3.10 NASA Data Sources (`/data-sources`)
Reference catalog of all connected satellite missions and internal APIs.
- Detailed specification cards for **`Landsat 8`**, **`Landsat 9`**, **`ICESat-2`**, and **`MODIS`** including spatial resolution, revisit cadence, NASA CMR collection short names (`HLSL30`, `ATL06`, `MOD10A1`), and derived spectral products.
- Documents internal GMEWS endpoints (`GET /api/observations` and `GET /api/nasa-search`).

---

### 3.11 Executive Risk Briefings (`/briefings`)
Decision-support report generator for civil defense and research stakeholders.
- Compiles the latest Siachen Basin metrics, 6-month deltas, site-by-site 4-tier rule evaluations, and the human-in-the-loop verification policy into a clean executive briefing.
- **Download `.MD`:** Exports a formatted Markdown briefing file (`GMEWS-Siachen-Briefing-YYYY-MM-DD.md`).
- **Print / Save PDF:** Formats the briefing cleanly via browser print/PDF export.

---

### 3.12 Live Documentation & YC Pitch Deck (`/docs`)
Publicly accessible pitch deck, team showcase, technical whitepaper, and live system mirror (no login required).
- **View Tabs:** Switch between *All Sections (Complete Dossier)*, *1. YC Pitch Deck*, *2. Team Poco (AI Congress)*, *3. Technical Whitepaper*, and *4. Live Telemetry View*.
- **Real-Time Section Filter:** Typing in the top `Search specs, models...` bar filters documentation sections immediately and renders quick-jump anchor pills.
- **Export PDF:** One-click `Export PDF` button in the sticky header.
- **Scheduled Publishing & Hidden Admin Controls:**
  - Default scheduled window: `June 10, 2026 00:00 → June 14, 2026 23:59` (`Asia/Dhaka, UTC+6`) with a local development/testing override enabled so judges and developers can review seamlessly.
  - For clean public presentation, the floating **Publishing Controls** button is hidden from regular visitors. Append **`?admin=1`** to `/docs` (i.e., `/docs?admin=1`) or press **`Ctrl+Shift+A`** to reveal the Admin Publishing Drawer and toggle visibility, schedule dates, or the dev bypass.

---

## 4. Backend API Reference

### `GET /api/observations`
Serves filtered historical 6-month records and live-evaluated risk assessments from `lib/gmews-data.ts`.
- **Optional Query Parameters:**
  - `glacierId` (`siachen` | `all`, default: `siachen`)
  - `season` (`January` | `July`)
  - `riskTier` (`Normal` | `Watch` | `Warning` | `Critical`)
  - `dataset` (`Landsat 8` | `Landsat 9` | `ICESat-2` | `MODIS`)
  - `startYear` / `endYear` (`2017` – `2026`)

### `GET /api/nasa-search`
Queries NASA's public Common Metadata Repository (`https://cmr.earthdata.nasa.gov/search/granules.json`) by bounding box and temporal window, returning real granule metadata with server-side TTL caching (never fabricates granules on error).

### `GET /api/nasa-derived`
Serves the audit-hardened processed NASA GeoTIFF (`HLSL30 v2.0`) and HDF5 (`ICESat-2 ATL06 V007`) dataset (`data/nasa-derived-siachen.json`) with SHA-256 source file manifests, Fmask cross-validation metrics, and software versions.

### `GET /api/system-status` & `GET /api/nasa-protected`
Reports live NASA CMR health, verified Siachen granule counts, latest acquisition timestamps, and secure server-side `NASA_EARTHDATA_TOKEN` configuration status (never exposes token material).

---

## 5. Suggested 3-Minute Live Demo Flow for Judges

1. **Start at Mission Control (`/`)**: Show the Siachen Basin overview, click *Teram Shehr Subglacial Basin* (`Critical • Provisional`), and demonstrate `Ctrl+K` global search.
2. **Show Authentic Processed NASA Data (`/time-series`)**: Present the 2024–2026 HLSL30 GeoTIFF table (BBox Snow/Ice + Fmask Bit 4/5 cross-check + SHA-256 file manifest) and the 4 ICESat-2 ATL06 HDF5 transects (explaining Spatial SD vs `h_li_sigma` vs `sigma_geo_h`), then click **Query NASA CMR** to pull live NASA Earthdata metadata.
3. **Show Spectral Reference & Visual Comparator (`/observations` & `/investigate`)**: Show live NASA CMR filtering and the distinction between NDSI `(B03-B06)/(B03+B06)` and McFeeters NDWI `(B03-B05)/(B03+B05)`.
4. **Show Provisional Risk & Human Verification (`/alerts`)**: Walk through the 4-tier provisional thresholds (`Normal → Watch → Warning → Critical`), adjust a *What-If* slider, and click **Mark Verified by Glaciologist**.
5. **Show Experimental GLOF Simulator & Dossier (`/glof-modeling` & `/docs`)**: Adjust dam-break sliders to demonstrate dynamic Froehlich/Manning-Strickler sensitivity (explicitly noting it is an experimental scenario simulator), and conclude on `/docs` showcasing **Team Poco**.
