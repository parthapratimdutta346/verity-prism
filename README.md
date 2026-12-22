# Verity Prism — Multi-Channel Fake News & Relevance Observatory

**[Live Demo → https://verity-prism.onrender.com](https://verity-prism.onrender.com)**

A zero-dependency real-time fake news detection and cross-channel verification web app.

## What It Does
- **Multi-Channel Cloud Triangulation**: Queries Google News Wire (RSS), Bing News Cloud (RSS), Hacker News Algolia API (with 2-word fallback), DuckDuckGo Cloud Instant Answers, and optional Wikipedia Knowledge API in parallel.
- **RAG-Grounded NVIDIA NIM AI Verification (BYOK)**: Users can plug in their own `nvapi-...` key (stored strictly in their own browser with **Session only** and one-click **Remove Key**) to run semantic claim-by-claim fact-checking against live retrieved evidence.
- **Exact Relevance Scoring**: Scores every discovered article against your claim using weighted keyword overlap, bigram matching, entity matching, and recency.
- **5-Axis Forensic Breakdown**: Visualizes *Channel Consensus*, *Source Authority*, *Relevance Alignment*, *Linguistic Integrity*, and *Temporal Coherence* in an animated SVG radar chart and Verity Index ring.
- **Interactive Triangulation Constellation**: Orbiting canvas graph linking your claim to discovered sources, color-coded by stance (`corroborates`, `disputes`, `context`). Click any node to inspect its evidence.
- **Linguistic Manipulation X-Ray**: Highlights sensationalism, conspiracy framing, urgency triggers, absolutist claims, clickbait hooks, and vague anonymous attribution inline.
- **Built-in Wikipedia Reader**: Opens Wikipedia summaries cleanly through `/api/wiki` with caching to avoid Wikimedia rate limits.
- **Scan Archive, PDF & JSON Export**: Saves verification history in `localStorage` and exports clean printable PDF or JSON forensic reports.

## Production Backend Hardening
- Per-host **circuit breakers** (`closed` → `open` → `half-open`)
- **Retries** with exponential backoff and jitter + per-request **timeouts**
- Per-IP **rate limiting** (`60 req/min` on `/api/*`), security headers, graceful shutdown, and `/api/metrics`
- Ready-to-deploy **Docker** (`Dockerfile`, `docker-compose.yml`), **Nginx** reverse proxy / load balancer (`nginx.conf`), **Kubernetes** manifest (`k8s/deployment.yaml`), **GitHub Actions CI/CD** (`.github/workflows/ci.yml`), and **Render Blueprint** (`render.yaml`)

## Run Locally
Requires Node.js 18+ (no `npm install` needed).

```powershell
node server.js
```

Then open [http://localhost:3456](http://localhost:3456) in your browser.
