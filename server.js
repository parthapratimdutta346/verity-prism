const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = process.env.PORT || 3456;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
  'may', 'might', 'must', 'shall', 'can', 'this', 'that', 'these', 'those', 'it',
  'its', 'they', 'them', 'their', 'we', 'our', 'you', 'your', 'he', 'him', 'his',
  'she', 'her', 'who', 'whom', 'which', 'what', 'when', 'where', 'why', 'how',
  'all', 'any', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such',
  'no', 'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very', 'just',
  'about', 'into', 'over', 'after', 'before', 'between', 'under', 'again', 'then',
  'once', 'here', 'there', 'out', 'up', 'down', 'off', 'also', 'new', 'says',
  'said', 'say', 'report', 'reports', 'reported', 'news', 'breaking', 'just',
  'now', 'today', 'yesterday', 'tomorrow', 'year', 'years', 'time', 'people',
]);

const SENSATIONAL_PATTERNS = [
  { regex: /\b(shocking|bombshell|explosive|unbelievable|jaw[- ]dropping|mind[- ]blowing|insane|outrageous|terrifying|catastrophic|miracle|secret|leaked|exposed|busted|destroyed|obliterated|annihilated)\b/gi, category: 'sensational', label: 'Sensational language', weight: 10 },
  { regex: /\b(they don't want you to know|mainstream media won't tell|suppressed truth|cover[- ]up|deep state|wake up|sheeple|hidden agenda|big pharma|globalists)\b/gi, category: 'conspiracy', label: 'Conspiracy framing', weight: 16 },
  { regex: /\b(urgent|act now|share before (it's|it is) deleted|breaking news|red alert|must read|spread the word|pass it on|warning)\b/gi, category: 'urgency', label: 'Urgency / viral trigger', weight: 12 },
  { regex: /\b(100%|guaranteed|proven beyond doubt|always|never|everyone knows|undeniable|impossible|totally|completely|every single)\b/gi, category: 'absolutist', label: 'Absolutist claim', weight: 7 },
  { regex: /\b(sources say|insider claims|anonymous source|rumor has it|word is|people are saying|experts warn|doctors hate|scientists baffled|leaked memo)\b/gi, category: 'unattributed', label: 'Vague attribution', weight: 11 },
  { regex: /\b(you won't believe|what happens next|number \d+ will shock|click here|secret trick|free money|instant cure|100% real)\b/gi, category: 'clickbait', label: 'Clickbait hook', weight: 13 },
];

const DEBUNK_REGEX = /\b(fake|hoax|false|debunk(ed|s|ing)?|misleading|myth|fabricated|rumo(u)?r|fact[- ]?check|no evidence|did not|didn't|not true|denied|scam|satire|parody|altered|manipulated|doctored|unfounded|baseless|disinformation|misinformation)\b/i;

const DOMAIN_AUTHORITY = [
  { match: /(snopes\.com|politifact\.com|factcheck\.org|fullfact\.org|leadstories\.com|afp\.com\/fact)/i, tier: 'Fact-Check', score: 95 },
  { match: /(reuters\.com|apnews\.com|bbc\.(com|co\.uk)|npr\.org|pbs\.org)/i, tier: 'Wire / Tier-1', score: 93 },
  { match: /(nature\.com|science\.org|who\.int|cdc\.gov|nasa\.gov|nih\.gov|arxiv\.org|thelancet\.com|nejm\.org|\.gov$|\.edu$)/i, tier: 'Institutional', score: 94 },
  { match: /(wikipedia\.org|britannica\.com)/i, tier: 'Encyclopedia', score: 86 },
  { match: /(nytimes\.com|washingtonpost\.com|theguardian\.com|wsj\.com|bloomberg\.com|ft\.com|economist\.com|cnbc\.com|forbes\.com|time\.com|aljazeera\.com|dw\.com|france24\.com)/i, tier: 'Major Outlet', score: 82 },
  { match: /(techcrunch\.com|theverge\.com|arstechnica\.com|wired\.com|scientificamerican\.com|space\.com|phys\.org|cnn\.com|nbcnews\.com|cbsnews\.com|abcnews\.go\.com)/i, tier: 'Major Outlet', score: 79 },
  { match: /(news\.ycombinator\.com|reddit\.com)/i, tier: 'Community Pulse', score: 56 },
  { match: /(medium\.com|substack\.com|youtube\.com|twitter\.com|x\.com|tiktok\.com|facebook\.com|instagram\.com)/i, tier: 'Social / Blog', score: 42 },
];

const SOURCE_NAME_AUTHORITY = [
  { match: /reuters|associated press|ap news|bbc|npr|pbs|snopes|politifact|factcheck|nasa|who|cdc|nature|science magazine/i, tier: 'Wire / Tier-1', score: 92 },
  { match: /new york times|washington post|the guardian|wall street journal|bloomberg|financial times|cnbc|economist|al jazeera|dw|france 24/i, tier: 'Major Outlet', score: 83 },
  { match: /cnn|nbc|cbs|abc|forbes|time|techcrunch|the verge|ars technica|wired|space\.com|phys\.org|indian express|the hindu|times of india|hindustan times|ndtv/i, tier: 'Major Outlet', score: 77 },
];

function decodeHtml(str = '') {
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function clamp(num, min, max) {
  return Math.max(min, Math.min(max, num));
}

function getHostname(rawUrl = '') {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function rateAuthority(url = '', sourceName = '') {
  const host = getHostname(url);
  for (const entry of DOMAIN_AUTHORITY) {
    if (host && entry.match.test(host)) {
      return { tier: entry.tier, score: entry.score, host };
    }
  }
  for (const entry of SOURCE_NAME_AUTHORITY) {
    if (sourceName && entry.match.test(sourceName)) {
      return { tier: entry.tier, score: entry.score, host: host || sourceName.toLowerCase() };
    }
  }
  return { tier: 'Independent / Web', score: 54, host: host || 'web' };
}

function tokenize(text = '') {
  return String(text)
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^['-]+|['-]+$/g, ''))
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function extractFeatures(text) {
  const tokens = tokenize(text);
  const freq = new Map();
  for (const t of tokens) {
    freq.set(t, (freq.get(t) || 0) + 1);
  }
  const keywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 12)
    .map(([word]) => word);

  const bigrams = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    bigrams.push(`${tokens[i]} ${tokens[i + 1]}`);
  }

  const entityMatches = String(text).match(/\b(?:[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}|[A-Z]{2,6})\b/g) || [];
  const entities = Array.from(
    new Set(
      entityMatches
        .map((e) => e.trim())
        .filter((e) => e.length > 2 && !STOP_WORDS.has(e.toLowerCase()))
    )
  ).slice(0, 8);

  const numbers = Array.from(new Set(String(text).match(/\b\d[\d,.]*(?:%|\s?(?:billion|million|trillion|thousand|km|miles|years|days|hours|°C|°F|\$))?\b/gi) || [])).slice(0, 8);
  const quotes = (String(text).match(/["“]([^"”]{8,140})["”]/g) || []).slice(0, 3);

  const queryParts = keywords.slice(0, 7);
  const searchQuery = (entities.slice(0, 2).join(' ') + ' ' + queryParts.filter((k) => !entities.join(' ').toLowerCase().includes(k)).slice(0, 5).join(' ')).trim() || text.slice(0, 80);

  return { keywords, bigrams, entities, numbers, quotes, searchQuery: searchQuery.slice(0, 110) };
}

function analyzeLinguistics(text) {
  const annotations = [];
  let penalty = 0;
  const counts = {
    sensational: 0,
    conspiracy: 0,
    urgency: 0,
    absolutist: 0,
    unattributed: 0,
    clickbait: 0,
  };

  for (const rule of SENSATIONAL_PATTERNS) {
    let match;
    rule.regex.lastIndex = 0;
    while ((match = rule.regex.exec(text)) !== null) {
      annotations.push({
        start: match.index,
        end: match.index + match[0].length,
        text: match[0],
        category: rule.category,
        label: rule.label,
      });
      counts[rule.category] = (counts[rule.category] || 0) + 1;
      penalty += rule.weight;
    }
  }

  // Sort annotations and drop overlaps
  annotations.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const cleanAnnotations = [];
  let lastEnd = -1;
  for (const ann of annotations) {
    if (ann.start >= lastEnd) {
      cleanAnnotations.push(ann);
      lastEnd = ann.end;
    }
  }

  const letters = text.replace(/[^a-zA-Z]/g, '');
  const upperLetters = text.replace(/[^A-Z]/g, '');
  const capsRatio = letters.length > 10 ? upperLetters.length / letters.length : 0;
  if (capsRatio > 0.35) penalty += Math.round((capsRatio - 0.35) * 45);

  const exclamations = (text.match(/!/g) || []).length;
  if (exclamations >= 1) penalty += Math.min(20, exclamations * 6);

  const questionSpikes = (text.match(/\?{2,}/g) || []).length;
  if (questionSpikes >= 1) penalty += questionSpikes * 6;

  const hedgingSignals = (text.match(/\b(according to|study|research|data|published|confirmed|announced|reported by|official|university|journal|agency|spokesperson)\b/gi) || []).length;
  const integrityBonus = Math.min(14, hedgingSignals * 4);

  const linguisticIntegrity = clamp(92 - Math.min(78, penalty) + integrityBonus, 8, 98);

  return {
    linguisticIntegrity,
    capsRatio: Number((capsRatio * 100).toFixed(1)),
    exclamations,
    hedgingSignals,
    flagsCount: cleanAnnotations.length,
    counts,
    annotations: cleanAnnotations,
  };
}

function scoreRelevance(itemText, features) {
  const haystack = itemText.toLowerCase();
  const itemTokens = new Set(tokenize(itemText));
  const matchedKeywords = [];

  for (const kw of features.keywords) {
    if (itemTokens.has(kw) || (kw.length >= 4 && haystack.includes(kw))) {
      matchedKeywords.push(kw);
    }
  }

  const kwScore = features.keywords.length > 0 ? matchedKeywords.length / Math.min(features.keywords.length, 8) : 0;

  let bigramHits = 0;
  for (const bg of features.bigrams) {
    if (haystack.includes(bg)) bigramHits++;
  }
  const bigramBonus = Math.min(0.25, bigramHits * 0.12);

  let entityHits = 0;
  for (const ent of features.entities) {
    if (haystack.includes(ent.toLowerCase())) entityHits++;
  }
  const entityBonus = features.entities.length > 0 ? Math.min(0.25, (entityHits / features.entities.length) * 0.25) : 0;

  const raw = kwScore * 0.62 + bigramBonus + entityBonus;
  return {
    score: clamp(Math.round(raw * 100), 8, 99),
    matchedKeywords: matchedKeywords.slice(0, 6),
  };
}

function classifyStance(itemText, relevanceScore, authorityScore) {
  if (DEBUNK_REGEX.test(itemText) && relevanceScore >= 28) {
    return 'disputes';
  }
  if (relevanceScore >= 46 && authorityScore >= 70) {
    return 'corroborates';
  }
  return 'context';
}

function formatAge(dateStr) {
  if (!dateStr) return 'Undated';
  const parsed = Date.parse(dateStr);
  if (Number.isNaN(parsed)) return 'Recent';
  const diffMs = Date.now() - parsed;
  if (diffMs < 0) return 'Recent';
  const hours = Math.floor(diffMs / 3600000);
  if (hours < 1) return 'Just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

function freshnessWeight(dateStr) {
  if (!dateStr) return 55;
  const parsed = Date.parse(dateStr);
  if (Number.isNaN(parsed)) return 55;
  const days = (Date.now() - parsed) / 86400000;
  if (days <= 2) return 96;
  if (days <= 7) return 88;
  if (days <= 30) return 78;
  if (days <= 180) return 66;
  if (days <= 365) return 58;
  return 46;
}

// --- Production Resilience: Retries, Circuit Breakers, Metrics & Rate Limiting ---
const serverMetrics = {
  startedAt: new Date().toISOString(),
  totalRequests: 0,
  verifyRequests: 0,
  rateLimited: 0,
  upstreamRetries: 0,
  circuitOpens: 0,
};

const circuitBreakers = new Map();
const CB_FAILURE_THRESHOLD = 3;
const CB_OPEN_MS = 45_000;

function getCircuitState(host) {
  let cb = circuitBreakers.get(host);
  if (!cb) {
    cb = { state: 'closed', failures: 0, openedAt: 0, lastError: null };
    circuitBreakers.set(host, cb);
  }
  if (cb.state === 'open' && Date.now() - cb.openedAt >= CB_OPEN_MS) {
    cb.state = 'half-open';
  }
  return cb;
}

function recordCircuitSuccess(host) {
  const cb = getCircuitState(host);
  cb.state = 'closed';
  cb.failures = 0;
  cb.openedAt = 0;
  cb.lastError = null;
}

function recordCircuitFailure(host, errMsg) {
  const cb = getCircuitState(host);
  cb.failures += 1;
  cb.lastError = errMsg;
  if (cb.state === 'half-open' || cb.failures >= CB_FAILURE_THRESHOLD) {
    if (cb.state !== 'open') serverMetrics.circuitOpens += 1;
    cb.state = 'open';
    cb.openedAt = Date.now();
  }
}

const rateBuckets = new Map();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_API = 60;

function isRateLimited(ip) {
  const now = Date.now();
  let bucket = rateBuckets.get(ip);
  if (!bucket || now - bucket.windowStart >= RATE_LIMIT_WINDOW_MS) {
    bucket = { windowStart: now, count: 0 };
    rateBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX_API;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(err) {
  if (!err) return false;
  if (err.name === 'AbortError') return true;
  const msg = String(err.message || '');
  return /HTTP (429|500|502|503|504)|ECONNRESET|ETIMEDOUT|fetch failed/i.test(msg);
}

async function fetchText(targetUrl, timeoutMs = 6000, headers = {}, maxRetries = 1) {
  const host = getHostname(targetUrl) || 'unknown';
  const cb = getCircuitState(host);
  if (cb.state === 'open') {
    const waitSec = Math.max(1, Math.ceil((CB_OPEN_MS - (Date.now() - cb.openedAt)) / 1000));
    throw new Error(`Circuit open for ${host} (retry in ${waitSec}s)`);
  }

  let lastErr;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(targetUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'VerityPrism/1.0 (News Verification Engine; +local)',
          Accept: 'application/json, application/xml, text/xml, text/html;q=0.9, */*;q=0.8',
          ...headers,
        },
        redirect: 'follow',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      recordCircuitSuccess(host);
      return text;
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries && isRetryableError(err)) {
        serverMetrics.upstreamRetries += 1;
        await sleep(220 * Math.pow(2, attempt) + Math.floor(Math.random() * 120));
        continue;
      }
      recordCircuitFailure(host, err.name === 'AbortError' ? 'timeout' : err.message);
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

function parseRssItems(xml, channelId, channelLabel) {
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null && items.length < 8) {
    const block = match[1];
    const titleRaw = (block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '';
    const linkRaw = (block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || '';
    const descRaw = (block.match(/<description>([\s\S]*?)<\/description>/i) || [])[1] || '';
    const pubDateRaw = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || '';
    const sourceRaw = (block.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1] || '';

    let title = decodeHtml(titleRaw);
    let source = decodeHtml(sourceRaw);
    if (!source && title.includes(' - ')) {
      const parts = title.split(' - ');
      const maybeSource = parts[parts.length - 1];
      if (maybeSource.length <= 36) {
        source = maybeSource;
        title = parts.slice(0, -1).join(' - ');
      }
    }

    const link = decodeHtml(linkRaw).trim();
    const snippet = decodeHtml(descRaw).slice(0, 220);
    if (!title || !link) continue;

    items.push({
      channel: channelId,
      channelLabel,
      title,
      snippet: snippet || `Coverage retrieved from ${source || channelLabel}.`,
      url: link,
      source: source || channelLabel,
      pubDate: pubDateRaw ? pubDateRaw.trim() : null,
      age: formatAge(pubDateRaw),
    });
  }
  return items;
}

async function queryGoogleNews(query) {
  const started = Date.now();
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
  try {
    const xml = await fetchText(url, 6000);
    const items = parseRssItems(xml, 'google_news', 'Google News Wire');
    return {
      id: 'google_news',
      name: 'Google News Wire',
      status: items.length ? 'live' : 'empty',
      latencyMs: Date.now() - started,
      items,
      note: items.length ? `${items.length} wire results` : 'No matching wire articles',
    };
  } catch (err) {
    return {
      id: 'google_news',
      name: 'Google News Wire',
      status: 'offline',
      latencyMs: Date.now() - started,
      items: [],
      note: err.name === 'AbortError' ? 'Timed out' : 'Unreachable from current network',
    };
  }
}

async function queryBingNews(query) {
  const started = Date.now();
  const url = `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss`;
  try {
    const xml = await fetchText(url, 6000);
    const items = parseRssItems(xml, 'bing_news', 'Bing News Cloud');
    return {
      id: 'bing_news',
      name: 'Bing News Cloud',
      status: items.length ? 'live' : 'empty',
      latencyMs: Date.now() - started,
      items,
      note: items.length ? `${items.length} indexed stories` : 'No matching stories',
    };
  } catch (err) {
    return {
      id: 'bing_news',
      name: 'Bing News Cloud',
      status: 'offline',
      latencyMs: Date.now() - started,
      items: [],
      note: err.name === 'AbortError' ? 'Timed out' : 'Unreachable from current network',
    };
  }
}

async function queryWikipedia(query) {
  const started = Date.now();
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=5&utf8=1`;
  try {
    const raw = await fetchText(url, 5500);
    const data = JSON.parse(raw);
    const hits = (data && data.query && data.query.search) || [];
    const items = hits.map((h) => ({
      channel: 'wikipedia',
      channelLabel: 'Wikipedia Knowledge',
      title: h.title,
      snippet: decodeHtml(h.snippet || '').slice(0, 220),
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(h.title).replace(/\s+/g, '_'))}`,
      source: 'Wikipedia',
      pubDate: h.timestamp || null,
      age: formatAge(h.timestamp),
    }));
    return {
      id: 'wikipedia',
      name: 'Wikipedia Knowledge',
      status: items.length ? 'live' : 'empty',
      latencyMs: Date.now() - started,
      items,
      note: items.length ? `${items.length} reference entries` : 'No encyclopedia match',
    };
  } catch (err) {
    return {
      id: 'wikipedia',
      name: 'Wikipedia Knowledge',
      status: 'offline',
      latencyMs: Date.now() - started,
      items: [],
      note: err.name === 'AbortError' ? 'Timed out' : 'Unreachable from current network',
    };
  }
}

async function queryHackerNews(query) {
  const started = Date.now();
  const shortQuery = String(query || '').split(/\s+/).filter(Boolean).slice(0, 2).join(' ');
  const tryQueries = shortQuery && shortQuery !== query ? [query, shortQuery] : [query];
  try {
    let hits = [];
    for (const q of tryQueries) {
      const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=5`;
      const raw = await fetchText(url, 5500);
      const data = JSON.parse(raw);
      hits = (data && data.hits) || [];
      if (hits.length > 0) break;
    }
    const items = hits
      .filter((h) => h.title)
      .map((h) => ({
        channel: 'hacker_news',
        channelLabel: 'Hacker News Cloud',
        title: h.title,
        snippet: `Community thread • ${h.points || 0} points • ${h.num_comments || 0} comments discussing this topic.`,
        url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
        source: h.url ? getHostname(h.url) || 'Hacker News' : 'Hacker News',
        pubDate: h.created_at || null,
        age: formatAge(h.created_at),
      }));
    return {
      id: 'hacker_news',
      name: 'Hacker News Cloud',
      status: items.length ? 'live' : 'empty',
      latencyMs: Date.now() - started,
      items,
      note: items.length ? `${items.length} community signals` : 'No community threads',
    };
  } catch (err) {
    return {
      id: 'hacker_news',
      name: 'Hacker News Cloud',
      status: 'offline',
      latencyMs: Date.now() - started,
      items: [],
      note: err.name === 'AbortError' ? 'Timed out' : 'Unreachable from current network',
    };
  }
}

async function queryDuckDuckGo(query) {
  const started = Date.now();
  const shortQuery = String(query || '').split(/\s+/).filter(Boolean).slice(0, 3).join(' ');
  const tryQueries = shortQuery && shortQuery !== query ? [query, shortQuery] : [query];
  try {
    let items = [];
    for (const q of tryQueries) {
      const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`;
      const raw = await fetchText(url, 5500);
      const data = JSON.parse(raw);

      if (data && data.AbstractText && data.AbstractURL) {
        items.push({
          channel: 'duckduckgo',
          channelLabel: 'DuckDuckGo Cloud',
          title: data.Heading || q,
          snippet: decodeHtml(data.AbstractText).slice(0, 220),
          url: data.AbstractURL,
          source: data.AbstractSource || getHostname(data.AbstractURL) || 'DuckDuckGo',
          pubDate: null,
          age: 'Reference',
        });
      }

      const topics = Array.isArray(data?.RelatedTopics) ? data.RelatedTopics : [];
      for (const t of topics) {
        if (items.length >= 6) break;
        if (t && t.Text && t.FirstURL) {
          items.push({
            channel: 'duckduckgo',
            channelLabel: 'DuckDuckGo Cloud',
            title: decodeHtml(t.Text).slice(0, 96),
            snippet: decodeHtml(t.Text).slice(0, 220),
            url: t.FirstURL,
            source: getHostname(t.FirstURL) || 'DuckDuckGo',
            pubDate: null,
            age: 'Reference',
          });
        } else if (t && Array.isArray(t.Topics)) {
          for (const sub of t.Topics) {
            if (items.length >= 6) break;
            if (sub && sub.Text && sub.FirstURL) {
              items.push({
                channel: 'duckduckgo',
                channelLabel: 'DuckDuckGo Cloud',
                title: decodeHtml(sub.Text).slice(0, 96),
                snippet: decodeHtml(sub.Text).slice(0, 220),
                url: sub.FirstURL,
                source: getHostname(sub.FirstURL) || 'DuckDuckGo',
                pubDate: null,
                age: 'Reference',
              });
            }
          }
        }
      }
      if (items.length > 0) break;
    }

    return {
      id: 'duckduckgo',
      name: 'DuckDuckGo Cloud',
      status: items.length ? 'live' : 'empty',
      latencyMs: Date.now() - started,
      items,
      note: items.length ? `${items.length} instant web signals` : 'No instant answer match',
    };
  } catch (err) {
    return {
      id: 'duckduckgo',
      name: 'DuckDuckGo Cloud',
      status: 'offline',
      latencyMs: Date.now() - started,
      items: [],
      note: err.name === 'AbortError' ? 'Timed out' : 'Unreachable from current network',
    };
  }
}

async function resolveInputIfUrl(rawInput) {
  const trimmed = String(rawInput || '').trim();
  const isUrl = /^https?:\/\/\S+$/i.test(trimmed);
  if (!isUrl) {
    return { isUrl: false, sourceUrl: null, analysisText: trimmed, fetchedTitle: null };
  }

  let fetchedTitle = null;
  let fetchedDesc = '';
  try {
    const html = await fetchText(trimmed, 4500);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch) fetchedTitle = decodeHtml(titleMatch[1]);
    const descMatch = html.match(/<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']+)["']/i);
    if (descMatch) fetchedDesc = decodeHtml(descMatch[1]);
  } catch {
    // Fall back to slug parsing if page blocks scraping
  }

  let slugText = '';
  try {
    const parsed = new URL(trimmed);
    slugText = parsed.pathname.replace(/[-_/]+/g, ' ').replace(/\.\w+$/, '').trim();
  } catch {
    slugText = trimmed;
  }

  const analysisText = [fetchedTitle, fetchedDesc].filter(Boolean).join('. ') || slugText || trimmed;
  return {
    isUrl: true,
    sourceUrl: trimmed,
    sourceHost: getHostname(trimmed),
    sourceAuthority: rateAuthority(trimmed, ''),
    fetchedTitle,
    analysisText,
  };
}

function buildExecutiveSummary(verdict, verityScore, metrics, channelsSummary, evidenceCount, disputedCount, corroboratedCount) {
  const liveCount = channelsSummary.filter((c) => c.status === 'live').length;
  const totalChannels = channelsSummary.length;

  if (liveCount === 0 && evidenceCount === 0) {
    return `Live cloud channels could not be reached from this environment, so this assessment relies on local forensic linguistics (${metrics.linguisticIntegrity}/100 integrity). Connect to the internet to cross-verify against wire news, encyclopedias, and social channels.`;
  }

  if (verdict.key === 'likely_fake') {
    return `High deception risk detected. ${disputedCount > 0 ? `${disputedCount} retrieved source(s) directly dispute or debunk the claim` : `Zero corroborating sources and weak relevance (${metrics.relevanceAlignment}/100) across ${liveCount}/${totalChannels} live channels`}. Treat as unverified or false until confirmed by primary Tier-1 outlets.`;
  }

  if (corroboratedCount === 0 && metrics.relevanceAlignment < 38) {
    return `No corroborating coverage found. Across ${liveCount}/${totalChannels} live channels, ${evidenceCount} loosely related background item(s) appeared, but average relevance is only ${metrics.relevanceAlignment}/100 and 0 authoritative sources confirm this claim. Do not treat as verified.`;
  }

  if (verdict.key === 'misleading') {
    return `Mixed or unsubstantiated signal. Across ${liveCount}/${totalChannels} live channels (${evidenceCount} items analyzed), ${disputedCount > 0 ? `${disputedCount} source(s) raise red flags or debunk parts of the claim` : `0 sources directly corroborate the exact claim (avg relevance ${metrics.relevanceAlignment}/100)`}. Check the evidence cards below for context.`;
  }

  if (verdict.key === 'contested') {
    return `Partially relevant coverage found across ${liveCount}/${totalChannels} channels (${evidenceCount} items), with ${corroboratedCount} corroborating and ${disputedCount} disputing signals. Independent primary verification is recommended before sharing.`;
  }

  if (verdict.key === 'mostly_credible') {
    return `Strong alignment across ${liveCount}/${totalChannels} live channels. ${corroboratedCount} authoritative or high-relevance source(s) corroborate the topic with an average relevance score of ${metrics.relevanceAlignment}/100 and clean linguistic signals.`;
  }

  return `High-confidence verified signal. Multiple independent live channels (${liveCount}/${totalChannels}) strongly corroborate this claim with ${metrics.sourceAuthority}/100 source authority and ${metrics.linguisticIntegrity}/100 linguistic integrity.`;
}

function getVerdict(score) {
  if (score >= 80) return { key: 'verified', label: 'VERIFIED SIGNAL', tone: 'emerald' };
  if (score >= 65) return { key: 'mostly_credible', label: 'MOSTLY CREDIBLE', tone: 'emerald' };
  if (score >= 48) return { key: 'contested', label: 'CONTESTED / UNVERIFIED', tone: 'amber' };
  if (score >= 32) return { key: 'misleading', label: 'MISLEADING FRAMING', tone: 'amber' };
  return { key: 'likely_fake', label: 'HIGH RISK / LIKELY FAKE', tone: 'crimson' };
}

const NVIDIA_ENDPOINT = 'https://integrate.api.nvidia.com/v1/chat/completions';
const NVIDIA_EMBED_ENDPOINT = 'https://integrate.api.nvidia.com/v1/embeddings';
const DEFAULT_NVIDIA_MODEL = process.env.NVIDIA_MODEL || 'nvidia/nemotron-3.5-lightning-30b-a3b';
const DEFAULT_EMBED_MODEL = process.env.NVIDIA_EMBED_MODEL || 'nvidia/llama-3.2-nv-embedqa-1b-v1';

// --- True Vector-Embedding RAG Pipeline (Zero External Dependencies) ---
function extractReadableText(html = '') {
  return decodeHtml(
    String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<header[\s\S]*?<\/header>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
      .replace(/<aside[\s\S]*?<\/aside>/gi, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 4500);
}

function chunkText(text = '', chunkSize = 420, overlap = 60, maxChunks = 3) {
  const clean = String(text || '').trim();
  if (clean.length < 40) return [];
  const chunks = [];
  let start = 0;
  while (start < clean.length && chunks.length < maxChunks) {
    let end = Math.min(clean.length, start + chunkSize);
    if (end < clean.length) {
      const lastSpace = clean.lastIndexOf(' ', end);
      if (lastSpace > start + 120) end = lastSpace;
    }
    const piece = clean.slice(start, end).trim();
    if (piece.length >= 40) chunks.push(piece);
    if (end >= clean.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}

function cosineSimilarity(a = [], b = []) {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

async function embedTextsWithNvidia({ texts, inputType = 'passage', apiKey, model = DEFAULT_EMBED_MODEL }) {
  if (!texts.length) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const res = await fetch(NVIDIA_EMBED_ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        input: texts,
        model,
        input_type: inputType,
        encoding_format: 'float',
        truncate: 'END',
      }),
    });
    const raw = await res.text();
    if (!res.ok) {
      let msg = `Embeddings HTTP ${res.status}`;
      try {
        const j = JSON.parse(raw);
        msg = j.detail || j.error?.message || j.title || msg;
      } catch {
        // Keep HTTP error
      }
      throw new Error(msg);
    }
    const data = JSON.parse(raw);
    const items = Array.isArray(data?.data) ? data.data : [];
    items.sort((x, y) => (x.index || 0) - (y.index || 0));
    return items.map((it) => it.embedding || []);
  } finally {
    clearTimeout(timer);
  }
}

async function runVectorRagPipeline({ claim, evidence, apiKey }) {
  const started = Date.now();
  const candidates = evidence
    .filter((e) => /^https?:\/\//i.test(e.url) && !/wikipedia\.org/i.test(e.url))
    .slice(0, 6);

  // 1. Fetch full article body text in parallel (graceful fallback to RSS snippet)
  let articlesFetched = 0;
  const allChunks = [];

  await Promise.all(
    candidates.map(async (ev) => {
      let bodyText = '';
      try {
        const html = await fetchText(ev.url, 3500, {}, 0);
        bodyText = extractReadableText(html);
        if (bodyText.length >= 220) articlesFetched += 1;
      } catch {
        bodyText = '';
      }
      const sourceText = bodyText.length >= 220 ? bodyText : `${ev.title}. ${ev.snippet}`;
      const pieces = chunkText(sourceText, 420, 60, bodyText.length >= 220 ? 3 : 1);
      for (const text of pieces) {
        allChunks.push({
          id: ev.id,
          source: ev.source,
          title: ev.title,
          fromFullArticle: bodyText.length >= 220,
          text,
        });
      }
    })
  );

  // Also add snippet chunks for any remaining top evidence items (up to 20 total chunks)
  for (const ev of evidence.slice(0, 12)) {
    if (allChunks.length >= 20) break;
    if (candidates.some((c) => c.id === ev.id)) continue;
    allChunks.push({
      id: ev.id,
      source: ev.source,
      title: ev.title,
      fromFullArticle: false,
      text: `${ev.title}. ${ev.snippet}`.slice(0, 420),
    });
  }

  if (allChunks.length === 0) {
    return {
      used: false,
      embedModel: DEFAULT_EMBED_MODEL,
      articlesFetched: 0,
      chunksCreated: 0,
      chunksRetrieved: 0,
      latencyMs: Date.now() - started,
      topPassages: [],
      error: 'No passages available to embed',
    };
  }

  // 2. Embed claim (query) + all chunks (passages) with NVIDIA NIM Embeddings
  const [queryVecArr, passageVecs] = await Promise.all([
    embedTextsWithNvidia({ texts: [claim.slice(0, 1000)], inputType: 'query', apiKey }),
    embedTextsWithNvidia({ texts: allChunks.map((c) => c.text), inputType: 'passage', apiKey }),
  ]);

  const queryVec = queryVecArr[0] || [];
  if (!queryVec.length || passageVecs.length !== allChunks.length) {
    throw new Error('Embedding response mismatch');
  }

  // 3. In-memory cosine similarity vector search
  const scored = allChunks.map((chunk, idx) => {
    const sim = cosineSimilarity(queryVec, passageVecs[idx]);
    // Map cosine similarity (typically 0.1–0.85 for embedqa) to readable 0–100 score
    const similarityPct = clamp(Math.round(sim * 100), 0, 100);
    return { ...chunk, cosine: Number(sim.toFixed(4)), similarityPct };
  });

  scored.sort((a, b) => b.cosine - a.cosine);
  const topPassages = scored.slice(0, 6);

  // Boost/sync evidence semantic relevance from the best matching chunk vector score
  const bestByEv = new Map();
  for (const ch of scored) {
    const prev = bestByEv.get(ch.id);
    if (!prev || ch.similarityPct > prev) bestByEv.set(ch.id, ch.similarityPct);
  }
  for (const ev of evidence) {
    if (bestByEv.has(ev.id)) {
      ev.vectorSimilarity = bestByEv.get(ev.id);
    }
  }

  return {
    used: true,
    embedModel: DEFAULT_EMBED_MODEL,
    articlesFetched,
    chunksCreated: allChunks.length,
    chunksRetrieved: topPassages.length,
    latencyMs: Date.now() - started,
    topPassages,
    error: null,
  };
}

function extractJsonObject(raw = '') {
  const cleaned = String(raw)
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Model did not return valid JSON.');
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

function getVerdictByKey(key, fallbackScore) {
  const map = {
    verified: { key: 'verified', label: 'VERIFIED SIGNAL', tone: 'emerald' },
    mostly_credible: { key: 'mostly_credible', label: 'MOSTLY CREDIBLE', tone: 'emerald' },
    contested: { key: 'contested', label: 'CONTESTED / UNVERIFIED', tone: 'amber' },
    misleading: { key: 'misleading', label: 'MISLEADING FRAMING', tone: 'amber' },
    likely_fake: { key: 'likely_fake', label: 'HIGH RISK / LIKELY FAKE', tone: 'crimson' },
  };
  return map[key] || getVerdict(fallbackScore);
}

async function verifyWithNvidiaNim({ claim, evidence, ragPassages = [], linguistics, apiKey, model }) {
  const started = Date.now();
  const targetModel = String(model || DEFAULT_NVIDIA_MODEL).trim();
  const topEvidence = evidence.slice(0, 14);
  const evidenceBlock = topEvidence.length
    ? topEvidence
        .map(
          (e) =>
            `[${e.id}] Source: ${e.source} (${e.authorityTier}, authority=${e.authorityScore}, age=${e.age})\nTitle: ${e.title}\nSnippet: ${e.snippet}`
        )
        .join('\n\n')
    : 'NO LIVE EVIDENCE RETRIEVED FROM CLOUD CHANNELS.';

  const ragBlock = ragPassages.length
    ? `\n\nTOP VECTOR-RETRIEVED PASSAGES (COSINE SIMILARITY RANKED):\n` +
      ragPassages
        .map(
          (p, idx) =>
            `[RAG-${idx + 1} -> ${p.id}] (${p.source}, cosine=${p.cosine}, fullArticle=${p.fromFullArticle})\n${p.text}`
        )
        .join('\n\n')
    : '';

  const systemPrompt = `You are Verity Prism, a strict forensic fact-checking AI.
Analyze the user's news claim using ONLY the provided live cloud evidence plus linguistic integrity signals.
Do not invent sources. Cite evidence strictly by ID like [ev-1].
Respond with ONLY a valid JSON object matching this exact schema:
{
  "verityScore": 0-100,
  "verdictKey": "verified" | "mostly_credible" | "contested" | "misleading" | "likely_fake",
  "executiveSummary": "2-3 concise sentences explaining the verdict and citing [ev-X] IDs.",
  "claimChecks": [
    {
      "claim": "atomic sub-claim",
      "status": "supported" | "refuted" | "unverified",
      "reasoning": "1-2 sentences citing evidence",
      "citations": ["ev-1"]
    }
  ],
  "redFlags": ["concise framing/spin/manipulation observation"],
  "evidenceAssessments": [
    {
      "id": "ev-1",
      "stance": "corroborates" | "disputes" | "context",
      "relevanceScore": 0-100,
      "note": "brief reason"
    }
  ]
}`;

  const userPrompt = `CLAIM TO VERIFY:\n"""${claim.slice(0, 1500)}"""\n\nLOCAL LINGUISTIC SIGNALS:\nintegrity=${linguistics.linguisticIntegrity}/100, flags=${linguistics.flagsCount}, caps=${linguistics.capsRatio}%, exclamations=${linguistics.exclamations}\n\nLIVE CLOUD EVIDENCE:\n${evidenceBlock}${ragBlock}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 28000);
  try {
    const res = await fetch(NVIDIA_ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        model: targetModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.15,
        top_p: 0.9,
        max_tokens: 1200,
      }),
    });

    const rawText = await res.text();
    if (!res.ok) {
      let msg = `NVIDIA API HTTP ${res.status}`;
      try {
        const parsedErr = JSON.parse(rawText);
        if (parsedErr.detail || parsedErr.error?.message || parsedErr.title) {
          msg = parsedErr.detail || parsedErr.error?.message || parsedErr.title;
        }
      } catch {
        // Keep HTTP status message
      }
      throw new Error(msg);
    }

    const payload = JSON.parse(rawText);
    const content = payload?.choices?.[0]?.message?.content || '';
    const parsed = extractJsonObject(content);
    return {
      ok: true,
      model: targetModel,
      latencyMs: Date.now() - started,
      data: parsed,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function handleNvidiaTest(req, res) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 50_000) {
      res.writeHead(413, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Payload too large' }));
      return;
    }
  }
  let payload = {};
  try {
    payload = JSON.parse(body || '{}');
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
    return;
  }

  const apiKey = String(payload.apiKey || process.env.NVIDIA_API_KEY || '').trim();
  const model = String(payload.model || DEFAULT_NVIDIA_MODEL).trim();
  if (!apiKey) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'No NVIDIA API key provided.' }));
    return;
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const apiRes = await fetch(NVIDIA_ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Reply with OK' }],
        max_tokens: 8,
        temperature: 0,
      }),
    });
    const text = await apiRes.text();
    if (!apiRes.ok) {
      let msg = `NVIDIA API HTTP ${apiRes.status}`;
      try {
        const j = JSON.parse(text);
        msg = j.detail || j.error?.message || j.title || msg;
      } catch {
        // Ignore parse error
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: msg, latencyMs: Date.now() - started }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, model, latencyMs: Date.now() - started }));
  } catch (err) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: err.name === 'AbortError' ? 'Timed out' : err.message }));
  } finally {
    clearTimeout(timer);
  }
}

async function handleVerify(req, res) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 200_000) {
      res.writeHead(413, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Payload too large' }));
      return;
    }
  }

  let payload;
  try {
    payload = JSON.parse(body || '{}');
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
    return;
  }

  const rawInput = String(payload.input || '').trim();
  if (rawInput.length < 4) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Please enter a headline, claim, paragraph, or URL (at least 4 characters).' }));
    return;
  }

  const enabledChannels = Array.isArray(payload.channels) && payload.channels.length > 0
    ? payload.channels
    : ['google_news', 'bing_news', 'hacker_news', 'duckduckgo'];

  const startAll = Date.now();
  const resolved = await resolveInputIfUrl(rawInput);
  const analysisText = resolved.analysisText;
  const features = extractFeatures(analysisText);
  const linguistics = analyzeLinguistics(analysisText);

  const tasks = [];
  if (enabledChannels.includes('google_news')) tasks.push(queryGoogleNews(features.searchQuery));
  if (enabledChannels.includes('bing_news')) tasks.push(queryBingNews(features.searchQuery));
  if (enabledChannels.includes('wikipedia')) tasks.push(queryWikipedia(features.searchQuery));
  if (enabledChannels.includes('hacker_news')) tasks.push(queryHackerNews(features.searchQuery));
  if (enabledChannels.includes('duckduckgo')) tasks.push(queryDuckDuckGo(features.searchQuery));

  const channelResults = await Promise.all(tasks);

  // Deduplicate evidence by normalized title / URL
  const seen = new Set();
  const evidence = [];
  for (const ch of channelResults) {
    for (const item of ch.items) {
      const dedupeKey = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 64);
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const auth = rateAuthority(item.url, item.source);
      const rel = scoreRelevance(`${item.title} ${item.snippet}`, features);
      const stance = classifyStance(`${item.title} ${item.snippet}`, rel.score, auth.score);
      const freshness = freshnessWeight(item.pubDate);

      evidence.push({
        id: `ev-${evidence.length + 1}`,
        channel: item.channel,
        channelLabel: item.channelLabel,
        title: item.title,
        snippet: item.snippet,
        url: item.url,
        source: item.source,
        host: auth.host,
        authorityTier: auth.tier,
        authorityScore: auth.score,
        relevanceScore: rel.score,
        matchedKeywords: rel.matchedKeywords,
        stance,
        age: item.age,
        pubDate: item.pubDate,
        freshnessScore: freshness,
      });
    }
  }

  // Sort by combined relevance + authority
  evidence.sort((a, b) => (b.relevanceScore * 0.72 + b.authorityScore * 0.28) - (a.relevanceScore * 0.72 + a.authorityScore * 0.28));

  const relevantItems = evidence.filter((e) => e.relevanceScore >= 25);
  const topPool = relevantItems.length > 0 ? relevantItems.slice(0, 10) : evidence.slice(0, 6);

  const nvidiaConfig = payload.nvidia || {};
  const nvidiaEnabled = nvidiaConfig.enabled !== false;
  const nvidiaApiKey = String(nvidiaConfig.apiKey || process.env.NVIDIA_API_KEY || '').trim();
  const nvidiaModel = String(nvidiaConfig.model || DEFAULT_NVIDIA_MODEL).trim();

  let aiAnalysis = null;
  let ragResult = {
    used: false,
    embedModel: DEFAULT_EMBED_MODEL,
    articlesFetched: 0,
    chunksCreated: 0,
    chunksRetrieved: 0,
    latencyMs: 0,
    topPassages: [],
    error: nvidiaEnabled && !nvidiaApiKey ? 'No NVIDIA API key configured' : null,
  };
  let verificationEngine = {
    mode: 'heuristic',
    label: 'Heuristic Engine',
    model: null,
    latencyMs: 0,
    used: false,
    fallbackReason: nvidiaEnabled && !nvidiaApiKey ? 'No NVIDIA API key configured' : (!nvidiaEnabled ? 'Disabled in settings' : null),
  };

  if (nvidiaEnabled && nvidiaApiKey) {
    // Step 1: True Vector-Embedding RAG (fetch article bodies -> chunk -> embed -> cosine rank)
    try {
      ragResult = await runVectorRagPipeline({
        claim: analysisText,
        evidence,
        apiKey: nvidiaApiKey,
      });
    } catch (err) {
      ragResult.error = err.name === 'AbortError' ? 'Embedding request timed out' : err.message;
    }

    // Step 2: Grounded LLM verification using evidence + top vector-retrieved passages
    try {
      const llm = await verifyWithNvidiaNim({
        claim: analysisText,
        evidence,
        ragPassages: ragResult.topPassages || [],
        linguistics,
        apiKey: nvidiaApiKey,
        model: nvidiaModel,
      });
      if (llm && llm.ok && llm.data) {
        aiAnalysis = llm.data;
        verificationEngine = {
          mode: 'nvidia_nim',
          label: 'NVIDIA NIM AI',
          model: llm.model,
          latencyMs: llm.latencyMs,
          used: true,
          fallbackReason: null,
        };

        // Apply semantic stances & relevance from NVIDIA LLM back onto evidence
        if (Array.isArray(aiAnalysis.evidenceAssessments)) {
          const assessMap = new Map();
          for (const a of aiAnalysis.evidenceAssessments) {
            if (a && a.id) assessMap.set(String(a.id), a);
          }
          for (const ev of evidence) {
            const match = assessMap.get(ev.id);
            if (!match) continue;
            if (['corroborates', 'disputes', 'context'].includes(match.stance)) {
              ev.stance = match.stance;
            }
            if (typeof match.relevanceScore === 'number' && !Number.isNaN(match.relevanceScore)) {
              ev.relevanceScore = clamp(Math.round(match.relevanceScore), 0, 100);
            }
            if (match.note) {
              ev.aiNote = String(match.note).slice(0, 180);
            }
          }
          evidence.sort((a, b) => (b.relevanceScore * 0.72 + b.authorityScore * 0.28) - (a.relevanceScore * 0.72 + a.authorityScore * 0.28));
        }
      }
    } catch (err) {
      verificationEngine.fallbackReason = err.name === 'AbortError' ? 'NVIDIA NIM request timed out' : err.message;
    }
  }

  const corroboratedCount = evidence.filter((e) => e.stance === 'corroborates').length;
  const disputedCount = evidence.filter((e) => e.stance === 'disputes').length;
  const contextCount = evidence.filter((e) => e.stance === 'context').length;
  const liveChannelsCount = channelResults.filter((c) => c.status === 'live').length;

  const avgRelevance = topPool.length > 0
    ? Math.round(topPool.reduce((acc, e) => acc + e.relevanceScore, 0) / topPool.length)
    : 0;
  // Only count authority/freshness from genuinely relevant evidence (>= 38% relevance)
  const strongPool = evidence.filter((e) => e.relevanceScore >= 38);
  const avgAuthority = strongPool.length > 0
    ? Math.round(strongPool.reduce((acc, e) => acc + e.authorityScore, 0) / strongPool.length)
    : (evidence.length > 0 ? Math.min(44, Math.round(avgRelevance * 1.15)) : (resolved.sourceAuthority ? resolved.sourceAuthority.score : 32));
  const avgFreshness = strongPool.length > 0
    ? Math.round(strongPool.reduce((acc, e) => acc + e.freshnessScore, 0) / strongPool.length)
    : (evidence.length > 0 ? Math.min(42, Math.round(avgRelevance * 1.2)) : 35);

  let consensusScore;
  if (evidence.length === 0) {
    consensusScore = clamp(Math.round(linguistics.linguisticIntegrity * 0.42), 14, 42);
  } else if (corroboratedCount === 0 && disputedCount === 0) {
    // Only loosely related background items — no real corroboration!
    consensusScore = clamp(Math.round(avgRelevance * 0.85), 10, 38);
  } else {
    const channelDiversityBonus = Math.min(20, liveChannelsCount * 5);
    consensusScore = clamp(
      42 + corroboratedCount * 11 - disputedCount * 18 + channelDiversityBonus + (avgRelevance - 35) * 0.45,
      6,
      98
    );
  }

  // Weighted Verity Index (hard-capped when corroboration or relevance is missing)
  const urlPenalty = resolved.isUrl && resolved.sourceAuthority && resolved.sourceAuthority.score < 50 ? 10 : 0;
  const rawVerity = evidence.length > 0
    ? consensusScore * 0.36 + avgAuthority * 0.20 + avgRelevance * 0.20 + linguistics.linguisticIntegrity * 0.16 + avgFreshness * 0.08 - urlPenalty
    : linguistics.linguisticIntegrity * 0.52 + (resolved.sourceAuthority ? resolved.sourceAuthority.score * 0.22 : 8) - urlPenalty;

  let heuristicScore = clamp(Math.round(rawVerity), 4, 98);
  if (corroboratedCount === 0) {
    heuristicScore = Math.min(heuristicScore, avgRelevance < 35 ? 36 : 44);
  } else if (corroboratedCount === 1 && avgRelevance < 45) {
    heuristicScore = Math.min(heuristicScore, 58);
  }

  const hasAiScore = aiAnalysis && typeof aiAnalysis.verityScore === 'number' && !Number.isNaN(aiAnalysis.verityScore);
  const verityScore = hasAiScore ? clamp(Math.round(aiAnalysis.verityScore), 4, 98) : heuristicScore;
  const verdict = hasAiScore
    ? getVerdictByKey(aiAnalysis.verdictKey, verityScore)
    : getVerdict(verityScore);

  const metrics = {
    channelConsensus: Math.round(consensusScore),
    sourceAuthority: Math.round(avgAuthority),
    relevanceAlignment: Math.round(avgRelevance),
    linguisticIntegrity: linguistics.linguisticIntegrity,
    temporalCoherence: Math.round(avgFreshness),
  };

  const channelsSummary = channelResults.map(({ items, ...meta }) => ({
    ...meta,
    count: items.length,
  }));

  const response = {
    id: `scan_${Date.now()}`,
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - startAll,
    input: rawInput,
    analysisText,
    resolved,
    searchQuery: features.searchQuery,
    features,
    verityScore,
    heuristicScore,
    verdict,
    verificationEngine,
    rag: ragResult,
    aiAnalysis: aiAnalysis
      ? {
          claimChecks: Array.isArray(aiAnalysis.claimChecks) ? aiAnalysis.claimChecks : [],
          redFlags: Array.isArray(aiAnalysis.redFlags) ? aiAnalysis.redFlags : [],
        }
      : null,
    metrics,
    linguistics,
    counts: {
      totalEvidence: evidence.length,
      corroborates: corroboratedCount,
      disputes: disputedCount,
      context: contextCount,
      liveChannels: liveChannelsCount,
      totalChannels: channelResults.length,
    },
    channels: channelsSummary,
    evidence,
    summary:
      aiAnalysis && aiAnalysis.executiveSummary
        ? String(aiAnalysis.executiveSummary)
        : buildExecutiveSummary(
            verdict,
            verityScore,
            metrics,
            channelsSummary,
            evidence.length,
            disputedCount,
            corroboratedCount
          ),
  };

  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(response));
}

function serveStatic(req, res) {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        service: 'Verity Prism Verification Engine',
        uptime: Math.round(process.uptime()),
        nvidiaEnvConfigured: Boolean(process.env.NVIDIA_API_KEY),
        defaultNvidiaModel: DEFAULT_NVIDIA_MODEL,
      })
    );
    return;
  }

  let filePath = path.join(PUBLIC_DIR, urlPath === '/' ? 'index.html' : urlPath);
  const normalized = path.normalize(filePath);
  if (!normalized.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(normalized) || fs.statSync(normalized).isDirectory()) {
    filePath = path.join(PUBLIC_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': mime });
    res.end(content);
  });
}

const wikiCache = new Map();

async function handleWikiReader(req, res, parsedUrl) {
  const title = String(parsedUrl.searchParams.get('title') || '').trim();
  if (!title) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Missing Wikipedia title');
    return;
  }

  const normalizedTitle = title.replace(/_/g, ' ');
  const cacheKey = normalizedTitle.toLowerCase();
  const cached = wikiCache.get(cacheKey);
  let data = cached && Date.now() - cached.ts < 10 * 60 * 1000 ? cached.data : null;

  if (!data) {
    try {
      const apiUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;
      const raw = await fetchText(apiUrl, 6000, {
        'User-Agent': 'VerityPrism/1.0 (https://localhost:3456; contact@verityprism.local)',
        Accept: 'application/json',
      });
      data = JSON.parse(raw);
      wikiCache.set(cacheKey, { ts: Date.now(), data });
    } catch {
      data = null;
    }
  }

  const esc = (s = '') =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const wikiUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;
  const heading = data?.title || normalizedTitle;
  const desc = data?.description || 'Wikipedia reference entry';
  const extract = data?.extract || 'Wikimedia is temporarily rate-limiting direct article views on this network. You can still view search coverage via Google News or Bing News inside Verity Prism.';
  const thumb = data?.thumbnail?.source || '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(heading)} — Verity Prism Reader</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #06090f; color: #f5f2eb; line-height: 1.65; }
    .wrap { max-width: 780px; margin: 48px auto; padding: 28px 32px; background: rgba(12,18,29,0.92); border: 1px solid rgba(255,255,255,0.12); border-radius: 16px; }
    .eyebrow { font-family: Consolas, monospace; font-size: 11px; letter-spacing: 0.14em; color: #38bdf8; text-transform: uppercase; }
    h1 { margin: 8px 0 4px; font-size: 32px; line-height: 1.15; }
    .desc { margin: 0 0 20px; color: #98a2b3; font-size: 15px; }
    img { max-width: 220px; border-radius: 10px; float: right; margin: 0 0 14px 20px; border: 1px solid rgba(255,255,255,0.12); }
    p { margin: 0 0 18px; font-size: 16px; color: #e2e8f0; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 22px; padding-top: 16px; border-top: 1px solid rgba(255,255,255,0.1); clear: both; }
    a.btn { display: inline-block; padding: 9px 15px; border-radius: 9px; text-decoration: none; font-size: 13px; font-weight: 600; }
    .btn-primary { background: #f5f2eb; color: #06090f; }
    .btn-ghost { border: 1px solid rgba(255,255,255,0.18); color: #f5f2eb; }
  </style>
</head>
<body>
  <main class="wrap">
    <div class="eyebrow">Verity Prism • Built-in Wikipedia Reader</div>
    <h1>${esc(heading)}</h1>
    <div class="desc">${esc(desc)}</div>
    ${thumb ? `<img src="${esc(thumb)}" alt="${esc(heading)}" />` : ''}
    <p>${esc(extract)}</p>
    <div class="actions">
      <a class="btn btn-primary" href="/">← Back to Verity Prism</a>
      <a class="btn btn-ghost" href="https://news.google.com/search?q=${encodeURIComponent(heading)}" target="_blank" rel="noopener noreferrer">Search Google News ↗</a>
      <a class="btn btn-ghost" href="${esc(wikiUrl)}" target="_blank" rel="noopener noreferrer">Open on Wikipedia ↗</a>
    </div>
  </main>
</body>
</html>`;

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

const server = http.createServer(async (req, res) => {
  serverMetrics.totalRequests += 1;

  // API Gateway security headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
  const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local').split(',')[0].trim();

  // Lightweight per-IP rate limiting on API routes (excluding health/metrics)
  if (
    parsedUrl.pathname.startsWith('/api/') &&
    parsedUrl.pathname !== '/api/health' &&
    parsedUrl.pathname !== '/api/metrics' &&
    isRateLimited(clientIp)
  ) {
    serverMetrics.rateLimited += 1;
    res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '60' });
    res.end(JSON.stringify({ error: 'Rate limit exceeded (60 req/min). Please retry shortly.' }));
    return;
  }

  if (req.method === 'GET' && parsedUrl.pathname === '/api/metrics') {
    const circuits = {};
    for (const [host, cb] of circuitBreakers.entries()) {
      circuits[host] = {
        state: cb.state,
        failures: cb.failures,
        lastError: cb.lastError,
      };
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        uptimeSec: Math.round(process.uptime()),
        memoryMB: Math.round(process.memoryUsage().rss / 1048576),
        ...serverMetrics,
        circuitBreakers: circuits,
      })
    );
    return;
  }

  if (req.method === 'GET' && parsedUrl.pathname === '/api/wiki') {
    await handleWikiReader(req, res, parsedUrl);
    return;
  }

  if (req.method === 'POST' && parsedUrl.pathname === '/api/verify') {
    serverMetrics.verifyRequests += 1;
    await handleVerify(req, res);
    return;
  }

  if (req.method === 'POST' && parsedUrl.pathname === '/api/nvidia-test') {
    await handleNvidiaTest(req, res);
    return;
  }

  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`Verity Prism running at http://localhost:${PORT}`);
});

function gracefulShutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
