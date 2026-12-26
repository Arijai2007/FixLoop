# FixLoop
AI-powered civic issue resolution · Hackathon prototype

A citizen may see a closed ticket while the pothole is still there. FixLoop keeps repair evidence, verification and citizen confirmation separate. A failed repair reopens the original work order with its history intact. A fresh complaint near a previously closed issue flags a possible recurrence.

## Run locally
Use Node 22+, Python 3.12 and a virtual environment. From the repository root run:

    npm ci
    npm run build
    python -m pip install -r requirements.txt
    python -m uvicorn main:app --port 8000

Open http://127.0.0.1:8000 and keep the same browser profile for tracking. Run tests with python -m pytest -q after building. Tests use a temporary SQLite database and simulated vision verdicts.

Alternatively run:

    docker build -t fixloop .
    docker run --rm -p 127.0.0.1:8000:8000 -v fixloop-data:/app/data fixloop

For a Docker host set PORT, attach persistent writable storage at /app/data and use one process. Pass configuration through environment variables or use --env-file .env locally. The Dockerfile serves the React bundle and REST API on the same origin.

## Configuration
Copy .env.example to .env. Never commit keys. Defaults enable an open, fictional Ghaziabad sandbox. Use fictional reports and media only.

- ADMIN_PASSWORD protects the staff view. Blank allows everyone to enter demo staff mode. Set a strong value before hosting. SEED=0 skips sample cases on a new database.
- Leaflet and OpenStreetMap need no API key. Use GPS on HTTPS or localhost, tap the map, or enter coordinates. For large-scale use configure a dedicated tile provider.
- VISION_KEY enables server-side Gemini intake and comparison. Set VISION_MODEL to an available multimodal model. EMBEDDING_MODEL optionally names a Gemini embedding model supporting 256 dimensions. With these enabled text and evidence may be transmitted to Google. Maps receive marker coordinates. Obtain consent before using real data.
- DATABASE_URL accepts postgresql+psycopg://user:password@host/db with pgvector installed and vector extension enabled or creation privileges. Defaults to SQLite. Each master stores a JSON case history and a vector. S3_BUCKET plus standard AWS credentials and optional S3_ENDPOINT enable private object storage. Otherwise uploads stay under data. Keep the signing secret there persistent.
- OFFLINE_TEAMS accepts comma-separated crew identifiers such as North 2,South 1. The two service zones split at latitude 28.67 for demonstration. Replace with city boundaries and actual rosters before field use.

## Three-minute walkthrough
1. Report a deep pothole near a school with a photo, location and impact estimate. Repeat at the same point. Show the matching log and the single work order. A second browser profile counts as another citizen.
2. Enter Staff access. Show priority, map, crew and the overdue sample in SLA monitor. Open the new case and start work. Attach a repair photo and remarks.
3. Without a model, approve or reject after reviewing evidence. With vision, an uncertain result goes to a reviewer. A rejection requests rework. Return to citizen mode and dispute a verified repair, then repeat with good evidence and confirm. All linked reporting sessions must confirm for closure.
4. Report the same issue again after closure to show the recurrence flag. Open Analytics and Activity log.

## Implementation and boundaries
React, Tailwind and FastAPI expose the dashboard, signed citizen browser sessions, staff access, uploads and in-app inbox. LangGraph runs intake → matching → priority → dispatch, plus verification on repair submission. GET /docs shows API routes. The process scans deadlines every 30 seconds and the UI refreshes every 12 seconds. Reminders and supervisor escalations appear in the shared staff inbox. No external municipal tickets, email or SMS are sent.

Matching checks category and 45 m proximity, then cosine similarity. Without model access it uses normalized hashed keywords and category synonyms. Priority uses risk terms, category, report count, affected population and recurrence. Example deadlines are 6/24/72 hours. Assignment chooses the least loaded available crew. Reopened work gets six hours. The local fallback uses text and citizen category only. Missing or inconclusive visual evidence requires human review.

This is a single-process prototype. Case matching scans records, writes serialize and role authentication is simplified. Demo data is synthetic. Automated verdicts and matches can be wrong. Before public civic use add verified accounts, department isolation, audit and retention controls, rate limits, upload scanning, location privacy, durable scheduling, and validated municipal policies. Browser sessions cannot be recovered if cookies are cleared.

## Static hackathon demo

Run `VITE_SANDBOX=true npm run build` on Linux/macOS or set `$env:VITE_SANDBOX="true"` before building in PowerShell. Serve dist on a static HTTPS host. This optional build uses IndexedDB in the current browser profile, keyword rules, proximity matching, simulated crews, in-app reminders during use and manual evidence review. It does not share records across devices, run LangGraph, or contact a vision service. Use fictional evidence. Clear site data to reset. Unset VITE_SANDBOX and rebuild for the full FastAPI version.
