# Verity Prism — Multi-Channel Fake News & Relevance Observatory

**[Live Demo → https://verity-prism.onrender.com](https://verity-prism.onrender.com)**

A zero-dependency real-time fake news detection and cross-channel verification web app.

## What It Does
- **Multi-Channel Cloud Triangulation**: Queries Google News Wire (RSS), Bing News Cloud (RSS), Hacker News Algolia API (with 2-word fallback), DuckDuckGo Cloud Instant Answers, and optional Wikipedia Knowledge API in parallel.
- **True Vector-Embedding RAG (NVIDIA NIM BYOK)**: When a user provides their `nvapi-...` key (kept strictly in their own browser with **Session only** and one-click **Remove Key**), Verity Prism fetches full article text, **chunks** passages with overlap, generates vector **embeddings** with `nvidia/llama-3.2-nv-embedqa-1b-v1`, ranks passages via in-memory **cosine similarity**, and passes the top retrieved passages into the LLM for citation-backed verification.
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

## Tech Stack — What Is Used
| Layer | Technology | Purpose |
|---|---|---|
| **Runtime & Server** | Node.js 22 (zero external npm dependencies) | Fast HTTP server, static hosting, API gateway, SSR Wikipedia reader |
| **Frontend & UI** | Semantic HTML5, custom CSS3, Vanilla JS | Zero-build observatory interface, responsive dark forensic lab theme |
| **Visualizations** | HTML5 `<canvas>` + inline SVG | Interactive Triangulation Constellation, 5-axis forensic radar, Verity ring |
| **RAG & Embeddings** | NVIDIA NIM Embeddings (`nvidia/llama-3.2-nv-embedqa-1b-v1`) + in-memory cosine vector search | Full-article extraction, overlapping chunking, dense vector embeddings, top-K passage retrieval |
| **AI Verification (BYOK)** | NVIDIA NIM (`integrate.api.nvidia.com`) | Claim-by-claim verification grounded in vector-retrieved passages (`nemotron-3.5-lightning-30b-a3b`, `nemotron-3-ultra-550b-a55b`, `qwen4-35b-a3b`, etc.) |
| **Live Cloud Channels** | Google News RSS, Bing News RSS, Hacker News Algolia API, DuckDuckGo Instant Answer API, Wikipedia API | Parallel multi-channel evidence retrieval with exact relevance scoring |
| **Resilience** | `AbortController`, exponential backoff, circuit breakers, sliding-window rate limiter | Fault tolerance against timeouts, `429`/`5xx` errors, and flaky upstream feeds |
| **Deployment & DevOps** | Docker, Docker Compose, Nginx, GitHub Actions CI/CD, Kubernetes YAML, Render | Containerization, reverse proxy, load balancing, automated checks, live cloud hosting |

## Why This Matters in Today's Era
1. **AI & Viral Misinformation Move Faster Than Human Fact-Checkers** — Rumors, manipulated headlines, and forwarded messages spread across WhatsApp, X, and Instagram in *minutes*. Traditional fact-checking sites can take hours or days to publish a single debunk. Verity Prism triages **any** claim in seconds against live news channels.
2. **Echo Chambers & Single-Source Bias** — Checking one website or social thread gives a distorted view. Cross-channel triangulation compares independent wires, indexed news, knowledge bases, and community discussions side by side.
3. **Black-Box Verdicts Erodes Trust** — Simply labeling a headline *"Fake"* or *"Real"* isn't enough. People need to see *why*: exact source relevance %, authority tiers, corroborating vs. disputing stances, linguistic manipulation cues, and direct links to primary sources.
4. **True Vector-Embedding RAG Instead of Hallucinations** — Asking a standalone chatbot whether breaking news is true often produces outdated or guessed answers. Verity Prism fetches full live articles, chunks them, embeds the claim and passages with `nvidia/llama-3.2-nv-embedqa-1b-v1`, retrieves the top cosine-similar passages in memory, and asks NVIDIA NIM to cite those exact retrieved chunks.
5. **Privacy-First Bring Your Own Key (BYOK)** — Visitors can plug in their own API key strictly in their own browser (with a **Session only** auto-wipe toggle and one-click **Remove Key**), without handing credentials to a central database.

## Run Locally
Requires Node.js 18+ (no `npm install` needed).

```powershell
node server.js
```

Then open [http://localhost:3456](http://localhost:3456) in your browser.
