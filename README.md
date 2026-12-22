# Verity Prism — Multi-Channel Fake News & Relevance Observatory

A zero-dependency real-time fake news detection and cross-channel verification web app.

## What It Does
- **Multi-Channel Cloud Triangulation**: Queries Google News Wire (RSS), Bing News Cloud (RSS), Wikipedia Knowledge API, Hacker News Algolia API, and Reddit Social Pulse in parallel.
- **Exact Relevance Scoring**: Scores every discovered article against your claim using weighted keyword overlap, bigram matching, entity matching, and recency.
- **5-Axis Forensic Breakdown**: Visualizes *Channel Consensus*, *Source Authority*, *Relevance Alignment*, *Linguistic Integrity*, and *Temporal Coherence* in an animated SVG radar chart and Verity Index ring.
- **Interactive Triangulation Constellation**: Orbiting canvas graph linking your claim to discovered sources, color-coded by stance (`corroborates`, `disputes`, `context`). Click any node to inspect its evidence.
- **Linguistic Manipulation X-Ray**: Highlights sensationalism, conspiracy framing, urgency triggers, absolutist claims, clickbait hooks, and vague anonymous attribution inline.
- **Scan Archive & JSON Export**: Saves verification history in `localStorage` and lets you export full forensic reports.

## Run Locally
Requires Node.js 18+ (no `npm install` needed).

```powershell
node server.js
```

Then open [http://localhost:3456](http://localhost:3456) in your browser.
