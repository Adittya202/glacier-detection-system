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
1. Continuous **6-month historical records** (January vs. July comparisons from 2017 to 2026).
2. Automated **spectral boundary measurements** using **NDSI** (snow/ice) and **NDWI** (glacial lakes), paired with **ICESat-2** laser elevation profiles.
3. Standardized **4-tier risk evaluations** (`Normal`, `Watch`, `Warning`, `Critical`) with **human-in-the-loop expert verification** so disaster management authorities receive evidence-based decision support rather than unverified automated evacuations.
4. Interactive **GLOF dam-break flood wave simulations** predicting arrival times and flood depths for downstream valleys.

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
   - Displays a real-time **System Health** meter (`99.8% Online` across NASA Earthdata, ICESat-2, and Landsat 9) and quick links to **NASA Sources & APIs** (`/data-sources`) and **System Documentation & Pitch** (`/docs`).
2. **Top Tactical Header**
   - **Sector Pill:** Displays the active primary basin (`Siachen Basin • 35.42° N, 77.10° E`).
   - **Global Command Search (`⌘K` / `Ctrl+K`):** Press `Ctrl+K` (Windows/Linux) or `⌘K` (macOS) from any page—or click the top search bar—to search in real time across **all 13 cataloged glaciers**, **active alerts**, **NASA satellite datasets**, and **platform workspaces**. Press `Esc` to close, or click any result to jump straight to that module.
   - **Sync & Alert Pills:** Shows NASA Harmony sync status, a clickable **`1 Critical Alert`** badge (jumps directly to `/alerts`), and a live ticking **UTC Clock**.

---

## 3. Feature-by-Feature Workspace Manual

### 3.1 Overview / Mission Control (`/`)
The primary situational-awareness screen for operators.
- **Interactive Siachen Basin Map:** Click-and-drag to pan, scroll wheel to zoom (`0.75x – 3.5x`), or click **Reset View**.
- **Layer Shader Controls:** Switch the map canvas between `SAR Coherence`, `Optical RGB`, `Elevation DEM`, and `Thermal IR`, and toggle **Flow Vectors** (`Vectors`) and **Subglacial Melt Masks** (`Basins`) on or off.
- **Interactive Site Pins & Floating HUD:** Click any map pin (*Teram Shehr*, *Siachen Trunk*, *Saltoro Hanging Wall*, *Nubra Snout*) to pan/zoom to that sector and inspect its unified risk badge (`Critical`, `Warning`, `Watch`, `Normal`), storage volume, and ICESat-2/InSAR displacement, with one-click deep links to **Investigate Site** (`/investigate`) and **GLOF Sim** (`/glof-modeling`).
- **Epoch Timeline Scrubber:** Drag the timeline slider (`Jan 2024 – Sep 2026`), press **Play/Pause** for automated epoch playback, or toggle **Compare (`T-12 Mo` / `Baseline '20`)**.
- **Environmental Advisories & Live Telemetry Stream:** Filter active advisories by tier (`All`, `Critical`, `Warning`, `Watch`) and monitor live-streaming satellite ingest packets (`LANDSAT 9`, `LANDSAT 8`, `ICESat-2`, `MODIS`) with category filters (`all`, `satellite`, `cv`, `alert`) and a **Streaming / Paused** toggle.

---

### 3.2 Surveillance Hub (`/dashboard`)
Executive analytics and KPI command view alongside the basin map.
- **4 Interactive Top KPI Cards:**
  1. *Glaciers Under Surveillance* (`13 Sites`) — click to toggle map flow vectors.
  2. *Subglacial & Melt Basins* (`42 Basins`, `+18.4% Vol`) — click to toggle basin polygon masks.
  3. *Cryosphere Threat Index* (`CRITICAL • TIER 4`) — click to focus on Teram Shehr.
  4. *Pipeline Throughput* (`14.8 GB/h`) — click to trigger an immediate ingest sync pulse.
- **Synchronized Geospatial Map, Epoch Playback, Unified 4-Tier Alert Cards, and Telemetry Feed.**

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

### 3.4 GLOF Hydrodynamic Modeling (`/glof-modeling`)
Physics-based dam-break flood simulation and downstream settlement arrival forecasting.
- **Empirical Physics Core:**
  - **Froehlich (2008) Breach Peak Discharge:** Computes catastrophic peak outflow ($Q_{\text{peak}}$) from reservoir storage volume and water head.
  - **Manning-Strickler Wave Translation:** Computes flood wave velocity, attenuation, peak water depth, and arrival time down the Nubra River channel.
- **Scenario Presets & Real-Time Sliders:**
  - Switch between **Baseline Drainage**, **Hanging Serac (Current)**, and **Catastrophic Overtopping**, or adjust **Breach Width (`m`)**, **Impulse Wave Height (`m`)**, and **Reservoir Storage (`M m³`)** sliders.
- **Interactive Flood Hydrograph & Valley Propagation Map:** Updates discharge curves ($Q$ in $\text{m}^3/\text{s}$ over time) and animated flood-wave propagation live as sliders move.
- **Downstream Settlement Impact Matrix:** Displays calculated wave arrival time (`T+42 min` at Warshi Outpost, `T+88 min` at Panamik, `T+145 min` at Tegar Bridge, `T+210 min` at Nubra Confluence), peak flood depth (`m`), flow velocity (`m/s`), and designated high-ground safe altitudes.

---

### 3.5 Glaciers & Lakes Explorer (`/glaciers`)
Searchable inventory of Eastern Karakoram sectors and Himalayan reference glaciers.
- **13 Cataloged Assets:** Covers *Main Siachen Trunk*, *Teram Shehr*, *Saltoro Flank*, *Nubra Basin*, *Shyok Confluence*, and *Himalayan Reference* glaciers (*Imja*, *Tsho Rolpa*, *Gangotri*, *Baltoro*).
- **Search, Sector & 4-Tier Risk Filtering:** Filter dynamically by keyword, sector chip, or unified risk tier (`All`, `Critical`, `Warning`, `Watch`, `Normal`).
- **Grid View & Sortable Dense Table View:** Switch between visual cards and a multi-column sortable table (sort ascending/descending by Name, Sector, Area $\text{km}^2$, Ice Volume $\text{km}^3$, Velocity $\text{cm/d}$, or Mean Elevation $\text{m}$).
- **Analytical Detail Drawer:** Clicking any glacier opens a slide-out side panel showing Moraine Dam Integrity (`0–100%` bar), dynamic trend (*Surging / Accelerating / Retreating / Stable*), linear length, scientific assessment, and direct links to `/investigate` and `/glof-modeling`.

---

### 3.6 NASA Observations & Spectral Inspector (`/observations`)
Multi-sensor satellite scene browser and spectral index calculator.
- **Standardized NASA Dataset Filters:** Filter scenes by **`Landsat 8`**, **`Landsat 9`**, **`ICESat-2`**, and **`MODIS`**, or by sensor type (`Multispectral`, `Laser Altimetry`, `Snow / Albedo`) and keyword search.
- **5-Mode Spectral Band Switcher:** Switch any scene across **`RGB`**, **`FCC`** (False Color Composite), **`NDSI`** (Normalized Difference Snow Index), **`NDWI`** (Normalized Difference Water Index), and **`NIR/SWIR`** (Band Ratio).
- **Live Spectral Index Readout Card:** Automatically displays:
  - Exact mathematical formula: `(Green - SWIR) / (Green + SWIR)` for **NDSI**; `(Green - NIR) / (Green + NIR)` for **NDWI**; `NIR · Red · Green` for **FCC**; `Band 5 / Band 6` for **NIR/SWIR**.
  - Active pixel classification threshold (`NDSI > 0.40` snow/ice mask; `NDWI > 0.30` glacial lake water mask).
  - Extracted Siachen glacier or lake area (`km²`) and 6-month `ΔArea` (`km²` and `%`), paired with vector boundary overlays on the viewport.
- **Radiometric & Viewport Controls:** Adjust **Brightness (`50–150%`)**, **Contrast (`50–150%`)**, **Invert**, **Coordinate Grid (`grid_4x4`)**, pan, zoom, and reset fit-to-screen.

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

### 3.8 Historical Time-Series & 6-Month Comparison (`/time-series`)
Longitudinal trend analysis and live NASA Earthdata subsetting workspace.
- **6-Month Interval Comparison (January vs. July):**
  - Use quick presets (`Jan vs Jul 2025`, `Jan vs Jul 2026`, `2017 → 2026`) or pick any two semi-annual snapshots (`2017–2026`) from the dropdowns.
  - Displays side-by-side cards for **Glacier Area (NDSI, `km²`)**, **Glacial Lake Area (NDWI, `km²`)**, and **Mean Surface Elevation (ICESat-2, `m`)** with exact net changes, percentage deltas, and risk tier shifts.
- **2017–2024 Glacier Mass Balance (GMb) Chart:** Interactive SVG bar chart (`m w.e. y⁻¹`) with hover inspection, 8-year mean balance readout, and a least-squares linear trendline highlighting long-term mass loss.
- **2017–2024 Siachen Glacier Facies Distribution Chart:** Toggle between **Grouped** and **Stacked** bar views tracking **FPZ** (Firn/Percolation Zone), **WSZ** (Wet Snow Zone), **BIZ** (Bare Ice Zone), **DCIZ** (Debris-Covered Ice Zone), and **Total Ablation** percentages; click any year (`2017–2024`) to inspect exact facies numbers.
- **Live NASA Earthdata CMR Subsetting Panel:**
  - Select a region preset (*Siachen*, *Imja*, *Trakarding*, *Gangotri*, *Baltoro*) or enter any custom **Bounding Box (`W,S,E,N`)**, **Dataset (`Landsat 8/9`, `ICESat-2`, `MODIS`, `All`)**, and **Start / End Date**.
  - Clicking **Query NASA CMR** calls `/api/nasa-search` to fetch real granule metadata from NASA's Common Metadata Repository (`cmr.earthdata.nasa.gov`)—demonstrating targeted coordinate subsetting instead of full-scene downloads—with automatic offline fallback.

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
Queries NASA's public Common Metadata Repository (`https://cmr.earthdata.nasa.gov/search/granules.json`) by bounding box and temporal window, returning matching satellite granules (with automatic fallback to cached Siachen metadata when offline).
- **Optional Query Parameters:**
  - `bbox` (default: `76.75,35.15,77.45,35.75`)
  - `dataset` (`Landsat 8/9` | `ICESat-2` | `MODIS` | `all`)
  - `startDate` / `endDate` (`YYYY-MM-DD`)
  - `pageSize` (`1` – `25`, default: `10`)

---

## 5. Suggested 3-Minute Live Demo Flow for Judges

1. **Start at Mission Control (`/`)**: Show the Siachen Basin overview, click *Teram Shehr Subglacial Basin* (`Critical`), and demonstrate `Ctrl+K` global search.
2. **Show Spectral Extraction (`/observations` & `/investigate`)**: Switch between `NDSI` and `NDWI` on `/observations` to highlight the live formula & 6-month `ΔArea` card, then drag the before/after divider line on `/investigate`.
3. **Show 6-Month Historical Trends & Live NASA API (`/time-series`)**: Toggle `Jan vs Jul 2026`, inspect the `2017–2024` Mass Balance and Glacier Facies charts, and click **Query NASA CMR** to pull live NASA Earthdata granules for Siachen's bounding box.
4. **Show Automated Risk & Human Verification (`/alerts`)**: Walk through the 4-tier thresholds (`Normal → Watch → Warning → Critical`), drag a *What-If* slider, and click **Mark Verified by Glaciologist** to show human-in-the-loop decision support.
5. **Show Downstream Impact & Dossier (`/glof-modeling` & `/docs`)**: Adjust the dam-break sliders to show flood arrival lead times (`T+42 min` to Warshi), and conclude on `/docs` showcasing **Team Poco** and the full technical whitepaper.
