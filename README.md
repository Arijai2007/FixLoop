# FixLoop
AI-powered civic issue resolution · Hackathon prototype

A citizen may see a closed ticket while the pothole is still there. FixLoop keeps repair evidence, verification and citizen confirmation separate. A failed repair reopens the original work order with its history intact. A fresh complaint near a previously closed issue flags a possible recurrence.

**[Start here · Project walkthrough and three-minute demo](docs/WALKTHROUGH.md)**

[Open the hosted prototype](https://fixloop-lac.vercel.app) · [Frontend version](https://fixloop-lac.vercel.app/release.json) · [API health and version](https://fixloop-lac.vercel.app/api/health)

Use fictional reports only. The free API can take time to wake up and loses local data when replaced. This prototype does not contact a municipality. Use the offline presentation below for a simulated staff walkthrough.

<p align="center">
  <img src="docs/images/sign-in.jpg" alt="Citizen and staff sign-in page" width="48%">
  <img src="docs/images/analytics.jpg" alt="Analytics dashboard with simulated cases" width="48%">
</p>

## Repository guide

| Directory | Contents |
| --- | --- |
| [frontend](frontend/) | HTML entry point, React application, styles, metrics and offline simulation |
| [backend](backend/) | FastAPI routes, LangGraph workflows, staff accounts and Python dependencies |
| [tests](tests/) | [API tests](tests/api/), [web tests](tests/web/) and [browser workflows](tests/browser/) |
| [scripts](scripts/) | Standalone offline demo builder |
| [docs](docs/) | Project walkthrough, technical audit and screenshots |

Run all commands from the repository root. Vite writes the web build to `dist/`. Docker, Render and Vercel all use the root deployment files. The app stores local records in `data/`. Git ignores these records and generated builds.

## Sign in

The centered card keeps the form still while the illustrated streets respond to your pointer. Move near a marker to attract it or click the background for a ripple. Reduced motion turns these effects off. The illustration contains no live report or device location data. The theme button saves your preference locally.

Choose Citizen to register with a fictional username and a unique test password of 12–128 characters. Signing in on another device ends the previous account session. Sessions last up to eight hours. There is no password recovery. Guest mode keeps a separate browser identity and does not import guest reports into an account. Staff sign in with provisioned credentials. The offline presentation skips login.

Select Local rules to inspect matching, priority thresholds and deadlines. Refresh reloads configuration and reports, with a timestamp or error. After building, run `python tests/browser/check_portal.py` with Playwright and Chromium installed to test mobile login, logout, access modes and refresh recovery against a temporary server.

## Map and supervisor walkthrough

1. Select **Change location**, use GPS, enter coordinates or search for a public locality, and confirm the pin. The map opens there. Named city shortcuts are approximate. Refine them by dragging the pin.
2. Choose **Report an issue** and describe a pothole. Verify the suggested category and position. Nearby active reports visible to you within 100 m are highlighted before submission. The separate duplicate check uses 45 m and content similarity.
3. Submitting opens the saved case on the issue map. Use the category filter or **Fit all**. The map respects the same access limits as the report list. Citizens see their own reports and optional examples. The list remains usable if tiles fail.
4. Sign in under **Staff** as a provisioned supervisor. **Admin queue** excludes samples. Request inspection or escalate an active repair with an explanation. An escalation caps the remaining deadline at two hours and never extends an earlier deadline. It does not contact a municipality.

The API sends explicit public place queries to OpenStreetMap Nominatim, caches results in memory and limits upstream lookups to one per 1.1 seconds per process. Set GEOCODER_URL to a compatible search endpoint for dedicated hosting. Do not search for private addresses. Tiles and remote search require internet access. The skeleton street drawing on the sign-in page is illustrative.

## Run locally
Use Node 22+, Python 3.12 and a virtual environment. From the repository root run:

    npm ci
    npm run build
    python -m pip install -r backend/requirements.txt
    python -m uvicorn backend.main:app --port 8000

Open http://127.0.0.1:8000 and keep the same browser profile for tracking. Run tests with python -m pytest -q after building. Tests use a temporary SQLite database and simulated vision verdicts.

Alternatively run:

    docker build -t fixloop .
    docker run --rm -p 127.0.0.1:8000:8000 -v fixloop-data:/app/data fixloop

For a Docker host set PORT, attach persistent writable storage at /app/data and use one process. Pass configuration through environment variables or use --env-file .env locally. The Dockerfile serves the React bundle and REST API on the same origin.

## Configuration
Copy .env.example to .env. Never commit keys. Defaults show fictional Ghaziabad cases. Staff access starts locked. Use fictional reports and media only.

- SECURE_COOKIES=1 requires HTTPS for session cookies. Set this behind a TLS proxy. The old ADMIN_PASSWORD option is retired. SEED=0 skips sample cases on a new database.
- Leaflet and OpenStreetMap need no API key. Use GPS on HTTPS or localhost, tap the map, or enter coordinates. For large-scale use configure a dedicated tile provider.
- VISION_KEY enables server-side Gemini intake and comparison. Set VISION_MODEL to an available multimodal model. EMBEDDING_MODEL optionally names a Gemini embedding model supporting 256 dimensions. With these enabled text and evidence may be transmitted to Google. Maps receive marker coordinates. Obtain consent before using real data.
- DATABASE_URL accepts postgresql+psycopg://user:password@host/db with pgvector installed and vector extension enabled or creation privileges. Defaults to SQLite. Each master stores a JSON case history and a vector. S3_BUCKET plus standard AWS credentials and optional S3_ENDPOINT enable private object storage. Otherwise uploads stay under data. Keep the signing secret there persistent.
- OFFLINE_TEAMS accepts comma-separated crew identifiers such as North 2,South 1. The two service zones split at latitude 28.67 for demonstration. Replace with city boundaries and actual rosters before field use.

## Staff setup and permissions

Run these commands from the repository root on the API host. Each prompts for a separate password (12–128 characters). In Docker run them via `docker exec -it <container> python -m backend.accounts ...` with the same persistent data volume.

    python -m backend.accounts supervisor admin
    python -m backend.accounts roadcrew crew --department "Public Works"
    python -m backend.accounts inspector reviewer

Use `python -m backend.accounts --help` to list department names. Running the command again rotates access. Use `python -m backend.accounts roadcrew disable` to revoke it. Only the server operator can provision staff accounts. Keep data/accounts private. Accounts use salted scrypt hashes. Sessions expire in eight hours, on logout, account changes or server restart. Failed login attempts are throttled per client IP. Run a single worker.

| Role | Access |
| --- | --- |
| Citizen | Submit, view own reports and shared repair photos, confirm or dispute verified work |
| Crew | View assigned department cases and evidence, document inspections, start and submit repairs |
| Reviewer | View cases and evidence across departments, approve or reject manual reviews with notes |
| Admin | Monitor all departments, escalate repairs and request root-cause inspections, without crew or approval powers |

Staff must exit staff mode for citizen actions. Sample records are separate from real reports. Staff action history includes account names only in staff views. The static browser demo has a role simulator, no accounts and no security boundary. Test real RBAC using the API build.

## Three-minute walkthrough

Follow [one pothole from report to closure](docs/WALKTHROUGH.md). The guide includes a worked priority calculation, a timed offline demo, a workflow diagram and an alternate ending where the citizen disputes the repair.

Run `npm test` for the IndexedDB simulation and `python -m pytest -q` for API tests after building. The JavaScript test uses an in-memory IndexedDB implementation.

## Implementation and boundaries
React, Tailwind and FastAPI expose the dashboard, signed citizen browser sessions, staff access, uploads and in-app inbox. LangGraph runs intake → matching → priority → dispatch, plus verification on repair submission. GET /docs shows API routes. The process scans deadlines every 30 seconds and the UI refreshes every 12 seconds. Reminders and supervisor escalations appear in the shared staff inbox. No external municipal tickets, email or SMS are sent.

Matching checks category and 45 m proximity, then cosine similarity. Without model access it uses normalized hashed keywords and category synonyms. Priority uses risk terms, category, report count, affected population and recurrence. Example deadlines are 6/24/72 hours. Assignment chooses the least loaded available crew. Reopened work gets six hours. The local fallback uses text and citizen category only. Missing or inconclusive visual evidence requires human review.

This is a single-process prototype. Case matching scans records, writes serialize and role authentication is simplified. Demo data is synthetic. Automated verdicts and matches can be wrong. Before public civic use add recoverable citizen accounts, tamper-resistant audit and retention controls, report rate limits, upload scanning, location privacy, durable scheduling, and validated municipal policies. Guest reports cannot be recovered if cookies are cleared.

## Static hackathon demo

Run `VITE_SANDBOX=true npm run build` on Linux/macOS or set `$env:VITE_SANDBOX="true"` before building in PowerShell. Serve dist on a static HTTPS host. This optional build uses IndexedDB in the current browser profile, keyword rules, proximity matching, simulated crews, in-app reminders during use and manual evidence review. It does not share records across devices, run LangGraph, or contact a vision service. Use fictional evidence. Clear site data to reset. Unset VITE_SANDBOX and rebuild for the full FastAPI version.

## Analytics dashboard

Open Analytics to filter visible issues by creation time and department. Select a count, bar or status label to inspect the cases behind it. The volume chart splits the selected time window into eight equal intervals. Current workload excludes verified and closed cases. Average closure time uses only closed cases with valid timestamps.

## Offline competition mode

Run `npm ci` and `npm run presentation` once with dependencies available. Copy only `presentation/FixLoop.html` to the demo computer. Open that local file in Chromium with browser storage enabled. No server, API key, map tile download or online AI call is required for this mode. Hide examples and use the sample coordinates in the report form. Use the Staff access simulator to switch roles. Use fresh fictional data. Do not describe it as a live AI demonstration.

Optional browser regression after building the presentation: install Python Playwright and Chromium, then run `python tests/browser/check_presentation.py`. CHROME_PATH may point to an existing Chromium executable. The test blocks networking and checks for attempted web requests. See [competition review](docs/AUDIT.md) for the test matrix and limits.

The submitted category controls routing. Conflicting model or keyword evidence requests inspection. High priority claims always require human review of the repair. A valid lower-priority model verdict must include consistent location and repair fields and a nonempty rationale. This contract is a consistency check, not proof.

## GitHub continuous deployment

The linked demo uses a directly created Render service in Singapore. Do not create a second service for that deployment. For a new installation follow these steps.

1. Connect Render to this repository and create a Blueprint using render.yaml, branch main. This selects a free Docker web service with deploys on commit. Check /api/health for the deployed commit. Allow the service to wake from idle.
2. Connect Vercel to the same existing GitHub repository, root directory, production branch main. Set RENDER_API_ORIGIN to the actual Render HTTPS origin (ending .onrender.com, no path). Keep system Git variables enabled and leave VITE_SANDBOX and VITE_OFFLINE unset. vercel.ts proxies /api/* to Render on the same browser origin. Only use trusted production code with the production API.
3. Verify /release.json and /api/health on the Vercel domain after a push. Compare both release fields to the full GitHub commit. Builds finish separately. Idle frontend tabs check every 30 seconds and on returning to the tab. The check pauses while a report or other dialog is open. Backend updates take effect as Render switches traffic. If a build fails, inspect that provider's logs before announcing an update.

**Demo data only.** Free Render local SQLite and uploads are ephemeral. Use persistent PostgreSQL with pgvector and private S3 storage before relying on retained data. Keep SESSION_SECRET stable. Staff sessions end on restart. To bootstrap staff on an ephemeral instance, use Render secrets STAFF_SUPERVISOR_PASSWORD, STAFF_INSPECTOR_PASSWORD and STAFF_PUBLICWORKS_PASSWORD (also SANITATION, LIGHTING, WATERSUPPLY and STORMWATER) with separate strong passwords of 12–128 characters. Usernames are the lowercase middle segment. Never commit secrets. Provisioning runs on startup. Removing a variable alone does not revoke an account on persistent storage. Use the disable command too. VISION_KEY and model settings belong on Render only.

When RENDER_API_ORIGIN is absent Vercel builds the clearly labeled browser-only simulation. Set the Render origin and redeploy to switch to server storage and real staff authorization. Browser demo records are not migrated.
