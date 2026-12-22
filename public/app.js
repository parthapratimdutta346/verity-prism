(() => {
  const STORAGE_KEY = 'verity_prism_history_v1';
  const NVIDIA_KEY = 'verity_prism_nvidia_v1';
  const RING_CIRCUMFERENCE = 2 * Math.PI * 68;

  const state = {
    currentResult: null,
    stanceFilter: 'all',
    sortBy: 'relevance',
    searchQuery: '',
    history: [],
    nvidia: { enabled: true, apiKey: '', model: 'nvidia/nemotron-3.5-lightning-30b-a3b', sessionOnly: false, envConfigured: false },
    selectedNodeId: null,
    hoveredNodeId: null,
    constellationNodes: [],
    animFrame: null,
    pulsePhase: 0,
  };

  // DOM refs
  const el = {
    form: document.getElementById('verifyForm'),
    input: document.getElementById('claimInput'),
    charCounter: document.getElementById('charCounter'),
    btnScan: document.getElementById('btnScan'),
    formError: document.getElementById('formError'),
    channelPills: document.getElementById('channelPills'),
    engineStatus: document.getElementById('engineStatus'),
    telemetryStrip: document.getElementById('telemetryStrip'),
    telemetryTitle: document.getElementById('telemetryTitle'),
    telemetryMeta: document.getElementById('telemetryMeta'),
    telemetryGrid: document.getElementById('telemetryGrid'),
    emptyState: document.getElementById('emptyState'),
    resultsSection: document.getElementById('resultsSection'),
    scanTimestamp: document.getElementById('scanTimestamp'),
    scoreArc: document.getElementById('scoreArc'),
    verityScoreValue: document.getElementById('verityScoreValue'),
    verdictBadge: document.getElementById('verdictBadge'),
    verdictSummary: document.getElementById('verdictSummary'),
    statCorroborates: document.getElementById('statCorroborates'),
    statDisputes: document.getElementById('statDisputes'),
    statContext: document.getElementById('statContext'),
    radarSvg: document.getElementById('radarSvg'),
    metricBars: document.getElementById('metricBars'),
    canvas: document.getElementById('constellationCanvas'),
    nodeInspector: document.getElementById('nodeInspector'),
    inspectorStance: document.getElementById('inspectorStance'),
    inspectorTitle: document.getElementById('inspectorTitle'),
    inspectorMeta: document.getElementById('inspectorMeta'),
    inspectorSnippet: document.getElementById('inspectorSnippet'),
    inspectorRel: document.getElementById('inspectorRel'),
    inspectorLink: document.getElementById('inspectorLink'),
    closeInspector: document.getElementById('closeInspector'),
    xraySummaryBadges: document.getElementById('xraySummaryBadges'),
    xrayText: document.getElementById('xrayText'),
    entitiesChips: document.getElementById('entitiesChips'),
    numbersChips: document.getElementById('numbersChips'),
    searchQueryChip: document.getElementById('searchQueryChip'),
    stanceFilters: document.getElementById('stanceFilters'),
    sortEvidence: document.getElementById('sortEvidence'),
    searchEvidence: document.getElementById('searchEvidence'),
    evidenceList: document.getElementById('evidenceList'),
    btnExport: document.getElementById('btnExport'),
    btnExportPdf: document.getElementById('btnExportPdf'),
    btnHistory: document.getElementById('btnHistory'),
    historyCount: document.getElementById('historyCount'),
    btnNvidia: document.getElementById('btnNvidia'),
    nvDot: document.getElementById('nvDot'),
    nvStatusLabel: document.getElementById('nvStatusLabel'),
    engineUsedBadge: document.getElementById('engineUsedBadge'),
    aiReasoningPanel: document.getElementById('aiReasoningPanel'),
    aiModelMeta: document.getElementById('aiModelMeta'),
    aiLatencyBadge: document.getElementById('aiLatencyBadge'),
    aiClaimsGrid: document.getElementById('aiClaimsGrid'),
    aiRedFlagsWrap: document.getElementById('aiRedFlagsWrap'),
    aiRedFlagsList: document.getElementById('aiRedFlagsList'),
    ragPassagesWrap: document.getElementById('ragPassagesWrap'),
    ragStatsBadge: document.getElementById('ragStatsBadge'),
    ragPassagesList: document.getElementById('ragPassagesList'),
    nvidiaModalBackdrop: document.getElementById('nvidiaModalBackdrop'),
    nvidiaModal: document.getElementById('nvidiaModal'),
    btnCloseNvidia: document.getElementById('btnCloseNvidia'),
    nvEnabledToggle: document.getElementById('nvEnabledToggle'),
    nvSessionOnlyToggle: document.getElementById('nvSessionOnlyToggle'),
    nvApiKeyInput: document.getElementById('nvApiKeyInput'),
    nvEnvNote: document.getElementById('nvEnvNote'),
    nvModelSelect: document.getElementById('nvModelSelect'),
    nvTestResult: document.getElementById('nvTestResult'),
    btnRemoveNvidia: document.getElementById('btnRemoveNvidia'),
    btnTestNvidia: document.getElementById('btnTestNvidia'),
    btnSaveNvidia: document.getElementById('btnSaveNvidia'),
    drawerBackdrop: document.getElementById('drawerBackdrop'),
    historyDrawer: document.getElementById('historyDrawer'),
    historyList: document.getElementById('historyList'),
    btnCloseHistory: document.getElementById('btnCloseHistory'),
    btnClearHistory: document.getElementById('btnClearHistory'),
  };

  function resolveDisplayUrl(rawUrl = '') {
    const match = String(rawUrl).match(/^https?:\/\/en\.wikipedia\.org\/wiki\/([^#?]+)/i);
    if (match) {
      return `/api/wiki?title=${encodeURIComponent(decodeURIComponent(match[1]))}`;
    }
    return rawUrl;
  }

  function escapeHtml(str = '') {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toneColor(tone) {
    if (tone === 'emerald') return '#10B981';
    if (tone === 'amber') return '#F59E0B';
    if (tone === 'crimson') return '#EF4444';
    return '#38BDF8';
  }

  function stanceColor(stance) {
    if (stance === 'corroborates') return '#10B981';
    if (stance === 'disputes') return '#EF4444';
    return '#38BDF8';
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      state.history = raw ? JSON.parse(raw) : [];
    } catch {
      state.history = [];
    }
    el.historyCount.textContent = String(state.history.length);
  }

  function saveHistory(result) {
    const filtered = state.history.filter((item) => item.input !== result.input);
    filtered.unshift(result);
    state.history = filtered.slice(0, 20);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.history));
    } catch {
      // Ignore quota errors
    }
    el.historyCount.textContent = String(state.history.length);
  }

  function getSelectedChannels() {
    return Array.from(el.channelPills.querySelectorAll('input:checked')).map((i) => i.value);
  }

  function getChannelLabel(id) {
    const labels = {
      google_news: 'Google News Wire',
      bing_news: 'Bing News Cloud',
      wikipedia: 'Wikipedia Knowledge',
      hacker_news: 'Hacker News Cloud',
      duckduckgo: 'DuckDuckGo Cloud',
    };
    return labels[id] || id;
  }

  function loadNvidiaConfig() {
    try {
      const sessionRaw = sessionStorage.getItem(NVIDIA_KEY);
      const localRaw = localStorage.getItem(NVIDIA_KEY);
      const raw = sessionRaw || localRaw;
      if (raw) {
        const saved = JSON.parse(raw);
        state.nvidia.enabled = saved.enabled !== false;
        state.nvidia.apiKey = saved.apiKey || '';
        state.nvidia.sessionOnly = Boolean(sessionRaw) || Boolean(saved.sessionOnly);
        const validModels = Array.from(el.nvModelSelect.options).map((o) => o.value);
        state.nvidia.model = validModels.includes(saved.model)
          ? saved.model
          : 'nvidia/nemotron-3.5-lightning-30b-a3b';
      }
    } catch {
      // Ignore storage errors
    }
    updateNvidiaPill();
  }

  function saveNvidiaConfig() {
    state.nvidia.enabled = el.nvEnabledToggle.checked;
    state.nvidia.sessionOnly = el.nvSessionOnlyToggle.checked;
    state.nvidia.apiKey = el.nvApiKeyInput.value.trim();
    state.nvidia.model = el.nvModelSelect.value;
    const payload = JSON.stringify({
      enabled: state.nvidia.enabled,
      apiKey: state.nvidia.apiKey,
      model: state.nvidia.model,
      sessionOnly: state.nvidia.sessionOnly,
    });
    try {
      localStorage.removeItem(NVIDIA_KEY);
      sessionStorage.removeItem(NVIDIA_KEY);
      if (state.nvidia.sessionOnly) {
        sessionStorage.setItem(NVIDIA_KEY, payload);
      } else {
        localStorage.setItem(NVIDIA_KEY, payload);
      }
    } catch {
      // Ignore storage errors
    }
    updateNvidiaPill();
  }

  function removeNvidiaKey() {
    state.nvidia.apiKey = '';
    el.nvApiKeyInput.value = '';
    try {
      localStorage.removeItem(NVIDIA_KEY);
      sessionStorage.removeItem(NVIDIA_KEY);
    } catch {
      // Ignore storage errors
    }
    el.btnRemoveNvidia.hidden = true;
    el.nvTestResult.hidden = false;
    el.nvTestResult.className = 'nv-test-result ok';
    el.nvTestResult.textContent = 'API key removed from this browser.';
    updateNvidiaPill();
  }

  function updateNvidiaPill() {
    const ready = state.nvidia.enabled && (Boolean(state.nvidia.apiKey) || state.nvidia.envConfigured);
    el.nvDot.classList.toggle('active', ready);
    el.nvStatusLabel.textContent = ready
      ? 'NVIDIA AI: ACTIVE'
      : state.nvidia.enabled
      ? 'NVIDIA AI: SETUP'
      : 'NVIDIA AI: OFF';
  }

  async function checkHealth() {
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const data = await res.json();
        state.nvidia.envConfigured = Boolean(data.nvidiaEnvConfigured);
        if (data.defaultNvidiaModel && !localStorage.getItem(NVIDIA_KEY)) {
          state.nvidia.model = data.defaultNvidiaModel;
        }
        updateNvidiaPill();
        el.engineStatus.innerHTML = '<span class="status-dot"></span><span>ENGINE ONLINE</span>';
      } else {
        throw new Error();
      }
    } catch {
      el.engineStatus.innerHTML = '<span class="status-dot" style="background:#EF4444;box-shadow:0 0 10px #EF4444"></span><span>SERVER OFFLINE</span>';
    }
  }

  function renderTelemetryScanning(channels) {
    el.telemetryStrip.hidden = false;
    el.telemetryTitle.textContent = 'TRIANGULATING CLOUD CHANNELS...';
    el.telemetryMeta.textContent = 'LIVE';
    el.telemetryGrid.innerHTML = channels
      .map(
        (id) => `
      <div class="tel-card">
        <div class="tel-top">
          <span>${escapeHtml(getChannelLabel(id))}</span>
          <span class="tel-status scanning">SCAN</span>
        </div>
        <div class="tel-note">Querying live index...</div>
      </div>`
      )
      .join('');
  }

  function renderTelemetryDone(result) {
    el.telemetryStrip.hidden = false;
    el.telemetryTitle.textContent = `CHANNEL TELEMETRY — ${result.counts.liveChannels}/${result.counts.totalChannels} LIVE`;
    el.telemetryMeta.textContent = `${result.durationMs} ms total`;
    el.telemetryGrid.innerHTML = result.channels
      .map(
        (ch) => `
      <div class="tel-card">
        <div class="tel-top">
          <span>${escapeHtml(ch.name)}</span>
          <span class="tel-status ${escapeHtml(ch.status)}">${escapeHtml(ch.status)}</span>
        </div>
        <div class="tel-note">${escapeHtml(ch.note)} • ${ch.latencyMs}ms</div>
      </div>`
      )
      .join('');
  }

  function animateScore(target, color) {
    const offset = RING_CIRCUMFERENCE * (1 - target / 100);
    el.scoreArc.style.stroke = color;
    el.scoreArc.style.strokeDashoffset = String(offset);

    const startVal = Number(el.verityScoreValue.textContent) || 0;
    const duration = 650;
    const startTime = performance.now();
    function tick(now) {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.verityScoreValue.textContent = String(Math.round(startVal + (target - startVal) * eased));
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function renderRadar(metrics, color) {
    const axes = [
      { key: 'channelConsensus', label: 'Consensus' },
      { key: 'sourceAuthority', label: 'Authority' },
      { key: 'relevanceAlignment', label: 'Relevance' },
      { key: 'linguisticIntegrity', label: 'Integrity' },
      { key: 'temporalCoherence', label: 'Freshness' },
    ];
    const cx = 140;
    const cy = 128;
    const maxR = 82;
    const levels = [0.25, 0.5, 0.75, 1];

    function pt(angle, radius) {
      return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
    }

    const angleFor = (i) => -Math.PI / 2 + (i * Math.PI * 2) / axes.length;

    let svg = '';
    for (const lvl of levels) {
      const points = axes.map((_, i) => pt(angleFor(i), maxR * lvl).join(',')).join(' ');
      svg += `<polygon points="${points}" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="1" />`;
    }

    axes.forEach((ax, i) => {
      const [x, y] = pt(angleFor(i), maxR);
      const [lx, ly] = pt(angleFor(i), maxR + 22);
      svg += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="rgba(255,255,255,0.12)" stroke-width="1" />`;
      svg += `<text x="${lx}" y="${ly}" fill="#98a2b3" font-size="10.5" font-family="JetBrains Mono, monospace" text-anchor="middle" dominant-baseline="middle">${ax.label}</text>`;
    });

    const dataPts = axes
      .map((ax, i) => {
        const val = Math.max(8, Math.min(100, metrics[ax.key] || 0)) / 100;
        return pt(angleFor(i), maxR * val).join(',');
      })
      .join(' ');

    svg += `<polygon points="${dataPts}" fill="${color}" fill-opacity="0.18" stroke="${color}" stroke-width="2" />`;

    axes.forEach((ax, i) => {
      const val = Math.max(8, Math.min(100, metrics[ax.key] || 0)) / 100;
      const [x, y] = pt(angleFor(i), maxR * val);
      svg += `<circle cx="${x}" cy="${y}" r="3.6" fill="${color}" stroke="#06090f" stroke-width="1.5" />`;
    });

    el.radarSvg.innerHTML = svg;

    // Companion bars
    el.metricBars.innerHTML = axes
      .map((ax) => {
        const val = metrics[ax.key] || 0;
        const barColor = val >= 70 ? '#10B981' : val >= 45 ? '#F59E0B' : '#EF4444';
        return `
        <div class="metric-row">
          <div class="metric-row-head">
            <span>${ax.label}</span>
            <span>${val}/100</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${val}%;background:${barColor}"></div>
          </div>
        </div>`;
      })
      .join('');
  }

  function renderXRay(result) {
    const text = result.analysisText || result.input;
    const annotations = (result.linguistics && result.linguistics.annotations) || [];
    let html = '';
    let cursor = 0;

    for (const ann of annotations) {
      if (ann.start < cursor) continue;
      html += escapeHtml(text.slice(cursor, ann.start));
      html += `<span class="xray-mark ${escapeHtml(ann.category)}" title="${escapeHtml(ann.label)}">${escapeHtml(text.slice(ann.start, ann.end))}</span>`;
      cursor = ann.end;
    }
    html += escapeHtml(text.slice(cursor));
    el.xrayText.innerHTML = html;

    const ling = result.linguistics || {};
    const badges = [
      `Flags: ${ling.flagsCount || 0}`,
      `ALL-CAPS: ${ling.capsRatio || 0}%`,
      `Exclamations: ${ling.exclamations || 0}`,
      `Attribution cues: ${ling.hedgingSignals || 0}`,
    ];
    el.xraySummaryBadges.innerHTML = badges
      .map((b) => `<span class="xray-badge">${escapeHtml(b)}</span>`)
      .join('');

    const entities = (result.features && result.features.entities) || [];
    el.entitiesChips.innerHTML = entities.length
      ? entities.map((e) => `<span class="chip">${escapeHtml(e)}</span>`).join('')
      : '<span class="mono-muted">None detected</span>';

    const numbers = (result.features && result.features.numbers) || [];
    el.numbersChips.innerHTML = numbers.length
      ? numbers.map((n) => `<span class="chip">${escapeHtml(n)}</span>`).join('')
      : '<span class="mono-muted">None detected</span>';

    el.searchQueryChip.textContent = result.searchQuery || '—';
  }

  function renderEvidence() {
    const result = state.currentResult;
    if (!result) return;

    let items = result.evidence.slice();
    if (state.stanceFilter !== 'all') {
      items = items.filter((it) => it.stance === state.stanceFilter);
    }
    if (state.searchQuery.trim()) {
      const q = state.searchQuery.trim().toLowerCase();
      items = items.filter(
        (it) =>
          it.title.toLowerCase().includes(q) ||
          it.source.toLowerCase().includes(q) ||
          it.snippet.toLowerCase().includes(q) ||
          it.channelLabel.toLowerCase().includes(q)
      );
    }

    if (state.sortBy === 'authority') {
      items.sort((a, b) => b.authorityScore - a.authorityScore || b.relevanceScore - a.relevanceScore);
    } else if (state.sortBy === 'recent') {
      items.sort((a, b) => (Date.parse(b.pubDate || '') || 0) - (Date.parse(a.pubDate || '') || 0));
    } else {
      items.sort((a, b) => b.relevanceScore - a.relevanceScore || b.authorityScore - a.authorityScore);
    }

    if (items.length === 0) {
      el.evidenceList.innerHTML = `<div class="empty-evidence">${
        result.evidence.length === 0
          ? 'No live cloud articles were returned for this query. Check channel telemetry above to see network status.'
          : 'No sources match the active filter. Try switching to All or clearing the search box.'
      }</div>`;
      return;
    }

    el.evidenceList.innerHTML = items
      .map((item) => {
        const relColor = item.relevanceScore >= 60 ? '#10B981' : item.relevanceScore >= 38 ? '#38BDF8' : '#F59E0B';
        const kwHtml = (item.matchedKeywords || [])
          .map((k) => `<span class="kw-tag">${escapeHtml(k)}</span>`)
          .join('');
        return `
        <article class="ev-card">
          <div class="ev-top">
            <span class="stance-pill ${escapeHtml(item.stance)}">${escapeHtml(item.stance)}</span>
            <span class="tier-badge">${escapeHtml(item.authorityTier)} • ${item.authorityScore}</span>
          </div>
          <h3 class="ev-title">
            <a href="${escapeHtml(resolveDisplayUrl(item.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a>
          </h3>
          <p class="ev-snippet">${escapeHtml(item.snippet)}</p>
          ${item.aiNote ? `<p class="ev-ai-note">AI: ${escapeHtml(item.aiNote)}</p>` : ''}
          <div class="ev-rel">
            <span class="ev-rel-label">RELEVANCE</span>
            <div class="bar-track" style="flex:1">
              <div class="bar-fill" style="width:${item.relevanceScore}%;background:${relColor}"></div>
            </div>
            <span class="ev-rel-val">${item.relevanceScore}%</span>
          </div>
          ${kwHtml ? `<div class="ev-kw">${kwHtml}</div>` : ''}
          <div class="ev-footer">
            <span>${escapeHtml(item.source)}</span>
            <span>${escapeHtml(item.age)}</span>
          </div>
        </article>`;
      })
      .join('');
  }

  // Interactive Constellation Visualization
  function setupConstellation(result) {
    const items = result.evidence.slice(0, 14);
    state.selectedNodeId = null;
    state.hoveredNodeId = null;
    el.nodeInspector.hidden = true;

    const channelAngles = {
      google_news: -Math.PI * 0.8,
      bing_news: -Math.PI * 0.28,
      wikipedia: Math.PI * 0.15,
      hacker_news: Math.PI * 0.58,
      duckduckgo: Math.PI * 0.92,
    };

    const groupedCount = {};
    state.constellationNodes = items.map((item, idx) => {
      const base = channelAngles[item.channel] ?? (idx / Math.max(1, items.length)) * Math.PI * 2;
      const offsetIdx = groupedCount[item.channel] || 0;
      groupedCount[item.channel] = offsetIdx + 1;
      const angle = base + (offsetIdx - 1) * 0.24 + (idx % 2 === 0 ? -0.04 : 0.04);
      const normDist = 1 - Math.min(0.75, Math.max(0.18, item.relevanceScore / 115));
      return {
        id: item.id,
        item,
        angle,
        normDist: 0.42 + normDist * 0.44,
        radius: 6 + (item.authorityScore / 100) * 6,
        x: 0,
        y: 0,
        speed: (idx % 2 === 0 ? 1 : -1) * (0.00018 + (idx % 3) * 0.00007),
      };
    });

    if (state.animFrame) cancelAnimationFrame(state.animFrame);
    drawConstellation();
  }

  let lastCanvasSize = { w: 0, h: 0, dpr: 1 };

  function resizeCanvas() {
    const canvas = el.canvas;
    const rect = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(340, Math.floor(rect.height));
    const dpr = window.devicePixelRatio || 1;
    if (w !== lastCanvasSize.w || h !== lastCanvasSize.h || dpr !== lastCanvasSize.dpr) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      lastCanvasSize = { w, h, dpr };
    }
    return lastCanvasSize;
  }

  function drawConstellation() {
    if (!state.currentResult) return;
    const { w, h, dpr } = resizeCanvas();
    const ctx = el.canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.min(w, h) * 0.44;
    state.pulsePhase += 0.012;

    // Orbital guides
    [0.45, 0.72, 0.96].forEach((rMul) => {
      ctx.beginPath();
      ctx.arc(cx, cy, maxR * rMul, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.setLineDash([3, 6]);
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // Compute positions & draw links
    state.constellationNodes.forEach((n) => {
      n.angle += n.speed;
      n.x = cx + Math.cos(n.angle) * (maxR * n.normDist);
      n.y = cy + Math.sin(n.angle) * (maxR * n.normDist);
      const isActive = n.id === state.hoveredNodeId || n.id === state.selectedNodeId;
      const color = stanceColor(n.item.stance);

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(n.x, n.y);
      ctx.strokeStyle = isActive ? color : `${color}44`;
      ctx.lineWidth = isActive ? 2.2 : 1.1;
      ctx.stroke();

      // Animated signal pulse along beam
      const t = (state.pulsePhase + (n.radius * 0.13)) % 1;
      const px = n.x + (cx - n.x) * t;
      const py = n.y + (cy - n.y) * t;
      ctx.beginPath();
      ctx.arc(px, py, isActive ? 2.8 : 1.8, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });

    // Empty notice
    if (state.constellationNodes.length === 0) {
      ctx.fillStyle = '#98a2b3';
      ctx.font = '12px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Awaiting live cloud nodes — local linguistic telemetry active', cx, cy + 58);
    }

    // Center Claim Node
    const centerColor = toneColor(state.currentResult.verdict.tone);
    const pulseR = 24 + Math.sin(state.pulsePhase * 4) * 3;
    ctx.beginPath();
    ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
    ctx.fillStyle = `${centerColor}22`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fillStyle = '#0a0f18';
    ctx.strokeStyle = centerColor;
    ctx.lineWidth = 2.4;
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f5f2eb';
    ctx.font = '600 11px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(state.currentResult.verityScore), cx, cy);

    // Orbiting source nodes
    state.constellationNodes.forEach((n) => {
      const color = stanceColor(n.item.stance);
      const isActive = n.id === state.hoveredNodeId || n.id === state.selectedNodeId;
      if (isActive) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius + 7, 0, Math.PI * 2);
        ctx.fillStyle = `${color}28`;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
      ctx.fillStyle = '#0c121d';
      ctx.strokeStyle = color;
      ctx.lineWidth = isActive ? 2.5 : 1.6;
      ctx.fill();
      ctx.stroke();

      // Label
      const label = n.item.source.length > 16 ? `${n.item.source.slice(0, 15)}…` : n.item.source;
      ctx.fillStyle = isActive ? '#f5f2eb' : '#98a2b3';
      ctx.font = isActive ? '600 11px Space Grotesk, sans-serif' : '10px Space Grotesk, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(label, n.x, n.y + n.radius + 5);
    });

    state.animFrame = requestAnimationFrame(drawConstellation);
  }

  function findNodeAt(clientX, clientY) {
    const rect = el.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    for (const n of state.constellationNodes) {
      const dx = x - n.x;
      const dy = y - n.y;
      if (dx * dx + dy * dy <= (n.radius + 10) * (n.radius + 10)) {
        return n;
      }
    }
    return null;
  }

  function showInspector(node) {
    state.selectedNodeId = node.id;
    const item = node.item;
    el.inspectorStance.className = `stance-pill ${item.stance}`;
    el.inspectorStance.textContent = item.stance;
    el.inspectorTitle.textContent = item.title;
    el.inspectorMeta.textContent = `${item.source} • ${item.authorityTier} (${item.authorityScore}) • ${item.age}`;
    el.inspectorSnippet.textContent = item.snippet;
    el.inspectorRel.textContent = `RELEVANCE ${item.relevanceScore}%`;
    el.inspectorLink.href = resolveDisplayUrl(item.url);
    el.nodeInspector.hidden = false;
  }

  function renderResult(result) {
    state.currentResult = result;
    el.emptyState.hidden = true;
    el.resultsSection.hidden = false;
    el.btnExport.disabled = false;
    el.btnExportPdf.disabled = false;

    renderTelemetryDone(result);

    const color = toneColor(result.verdict.tone);
    el.scanTimestamp.textContent = new Date(result.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    animateScore(result.verityScore, color);

    el.verdictBadge.className = `verdict-badge ${result.verdict.tone}`;
    el.verdictBadge.textContent = result.verdict.label;
    el.verdictSummary.textContent = result.summary;

    el.statCorroborates.textContent = String(result.counts.corroborates);
    el.statDisputes.textContent = String(result.counts.disputes);
    el.statContext.textContent = String(result.counts.context);

    renderRadar(result.metrics, color);
    renderAiAnalysis(result);
    renderXRay(result);
    renderEvidence();
    setupConstellation(result);
  }

  function renderAiAnalysis(result) {
    const eng = result.verificationEngine || {};
    if (eng.used) {
      el.engineUsedBadge.className = 'engine-used-badge nvidia';
      el.engineUsedBadge.textContent = `NVIDIA AI • ${eng.model}`;
      el.engineUsedBadge.title = `Completed in ${eng.latencyMs}ms`;
    } else {
      el.engineUsedBadge.className = 'engine-used-badge';
      el.engineUsedBadge.textContent = 'HEURISTIC MODE';
      el.engineUsedBadge.title = eng.fallbackReason || '';
    }

    const ai = result.aiAnalysis;
    if (!ai || !eng.used) {
      el.aiReasoningPanel.hidden = true;
      return;
    }

    el.aiReasoningPanel.hidden = false;
    el.aiModelMeta.textContent = `Grounded in live cloud evidence • Model: ${eng.model}`;
    el.aiLatencyBadge.textContent = `${eng.latencyMs} ms`;

    const claims = Array.isArray(ai.claimChecks) ? ai.claimChecks : [];
    el.aiClaimsGrid.innerHTML = claims.length
      ? claims
          .map((c) => {
            const status = ['supported', 'refuted', 'unverified'].includes(c.status) ? c.status : 'unverified';
            const cites = Array.isArray(c.citations) && c.citations.length ? `Sources: ${c.citations.map((x) => `[${escapeHtml(x)}]`).join(' ')}` : '';
            return `
            <div class="ai-claim-card">
              <div class="ai-claim-top">
                <span class="ai-status ${status}">${status}</span>
                ${cites ? `<span class="ai-citations">${cites}</span>` : ''}
              </div>
              <p class="ai-claim-text">${escapeHtml(c.claim || '')}</p>
              <p class="ai-claim-reason">${escapeHtml(c.reasoning || '')}</p>
            </div>`;
          })
          .join('')
      : '<div class="empty-evidence">No sub-claims returned by model.</div>';

    const flags = Array.isArray(ai.redFlags) ? ai.redFlags.filter(Boolean) : [];
    if (flags.length > 0) {
      el.aiRedFlagsWrap.hidden = false;
      el.aiRedFlagsList.innerHTML = flags.map((f) => `<li>${escapeHtml(f)}</li>`).join('');
    } else {
      el.aiRedFlagsWrap.hidden = true;
    }

    const rag = result.rag || {};
    if (rag.used && Array.isArray(rag.topPassages) && rag.topPassages.length > 0) {
      el.ragPassagesWrap.hidden = false;
      el.ragStatsBadge.textContent = `${rag.chunksCreated} chunks → top ${rag.chunksRetrieved} • ${rag.articlesFetched} full article(s) • ${rag.latencyMs} ms`;
      el.ragPassagesList.innerHTML = rag.topPassages
        .map(
          (p) => `
          <div class="rag-card">
            <div class="rag-card-top">
              <span>[${escapeHtml(p.id)}] ${escapeHtml(p.source)}${p.fromFullArticle ? ' • FULL' : ' • SNIPPET'}</span>
              <span class="rag-sim">COS ${escapeHtml(String(p.cosine))} (${p.similarityPct}%)</span>
            </div>
            <p class="rag-text">${escapeHtml(p.text)}</p>
          </div>`
        )
        .join('');
    } else {
      el.ragPassagesWrap.hidden = true;
    }
  }

  function renderHistoryDrawer() {
    if (state.history.length === 0) {
      el.historyList.innerHTML = '<div class="empty-evidence">No saved scans yet. Run a verification scan to build your archive.</div>';
      return;
    }
    el.historyList.innerHTML = state.history
      .map(
        (item, idx) => `
      <button type="button" class="history-item" data-idx="${idx}">
        <div class="history-item-top">
          <span class="text-${escapeHtml(item.verdict.tone)}">${escapeHtml(item.verdict.label)}</span>
          <span>${item.verityScore}/100</span>
        </div>
        <div class="history-item-text">${escapeHtml(item.input)}</div>
      </button>`
      )
      .join('');
  }

  async function runVerification(rawText) {
    const channels = getSelectedChannels();
    el.formError.hidden = true;

    if (rawText.trim().length < 4) {
      el.formError.textContent = 'Please enter a headline, claim, paragraph, or URL (at least 4 characters).';
      el.formError.hidden = false;
      return;
    }
    if (channels.length === 0) {
      el.formError.textContent = 'Select at least one cloud verification channel.';
      el.formError.hidden = false;
      return;
    }

    el.btnScan.disabled = true;
    el.btnScan.querySelector('.btn-scan-label').textContent = 'Scanning Cloud...';
    renderTelemetryScanning(channels);

    try {
      const res = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: rawText.trim(),
          channels,
          nvidia: {
            enabled: state.nvidia.enabled,
            apiKey: state.nvidia.apiKey || undefined,
            model: state.nvidia.model,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification failed');

      saveHistory(data);
      renderResult(data);
      el.resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      el.formError.textContent = err.message || 'Unable to reach verification engine.';
      el.formError.hidden = false;
    } finally {
      el.btnScan.disabled = false;
      el.btnScan.querySelector('.btn-scan-label').textContent = 'Run Verification Scan';
    }
  }

  // Event wiring
  el.input.addEventListener('input', () => {
    el.charCounter.textContent = `${el.input.value.length} chars`;
  });

  el.channelPills.addEventListener('change', (e) => {
    const label = e.target.closest('.channel-pill');
    if (label) label.classList.toggle('active', e.target.checked);
  });

  document.querySelectorAll('.probe-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const text = chip.getAttribute('data-probe') || '';
      el.input.value = text;
      el.charCounter.textContent = `${text.length} chars`;
      runVerification(text);
    });
  });

  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    runVerification(el.input.value);
  });

  el.stanceFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-tab');
    if (!btn) return;
    el.stanceFilters.querySelectorAll('.filter-tab').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.stanceFilter = btn.getAttribute('data-filter') || 'all';
    renderEvidence();
  });

  el.sortEvidence.addEventListener('change', () => {
    state.sortBy = el.sortEvidence.value;
    renderEvidence();
  });

  el.searchEvidence.addEventListener('input', () => {
    state.searchQuery = el.searchEvidence.value;
    renderEvidence();
  });

  el.canvas.addEventListener('mousemove', (e) => {
    const node = findNodeAt(e.clientX, e.clientY);
    state.hoveredNodeId = node ? node.id : null;
    el.canvas.style.cursor = node ? 'pointer' : 'default';
  });

  el.canvas.addEventListener('click', (e) => {
    const node = findNodeAt(e.clientX, e.clientY);
    if (node) {
      showInspector(node);
    } else {
      state.selectedNodeId = null;
      el.nodeInspector.hidden = true;
    }
  });

  el.closeInspector.addEventListener('click', () => {
    state.selectedNodeId = null;
    el.nodeInspector.hidden = true;
  });

  function exportPdfReport() {
    const r = state.currentResult;
    if (!r) return;

    const toneBg = r.verdict.tone === 'emerald' ? '#ecfdf5' : r.verdict.tone === 'amber' ? '#fffbeb' : '#fef2f2';
    const toneInk = r.verdict.tone === 'emerald' ? '#047857' : r.verdict.tone === 'amber' ? '#b45309' : '#b91c1c';
    const eng = r.verificationEngine || {};
    const engLabel = eng.used ? `NVIDIA NIM AI (${eng.model} • ${eng.latencyMs}ms)` : 'Heuristic Engine';

    const metricRows = [
      ['Channel Consensus', r.metrics.channelConsensus],
      ['Source Authority', r.metrics.sourceAuthority],
      ['Relevance Alignment', r.metrics.relevanceAlignment],
      ['Linguistic Integrity', r.metrics.linguisticIntegrity],
      ['Temporal Freshness', r.metrics.temporalCoherence],
    ]
      .map(
        ([label, val]) => `
        <div class="m-row">
          <div class="m-lbl">${escapeHtml(label)}</div>
          <div class="m-track"><div class="m-fill" style="width:${val}%;background:${val >= 70 ? '#059669' : val >= 45 ? '#d97706' : '#dc2626'}"></div></div>
          <div class="m-val">${val}/100</div>
        </div>`
      )
      .join('');

    const claimsHtml =
      r.aiAnalysis && Array.isArray(r.aiAnalysis.claimChecks) && r.aiAnalysis.claimChecks.length
        ? `<section>
            <h2>AI Claim-by-Claim Verification</h2>
            ${r.aiAnalysis.claimChecks
              .map(
                (c) => `
              <div class="claim-box">
                <div class="claim-head">
                  <span class="badge ${escapeHtml(c.status)}">${escapeHtml(c.status)}</span>
                  <span class="muted">${Array.isArray(c.citations) ? c.citations.map((x) => `[${escapeHtml(x)}]`).join(' ') : ''}</span>
                </div>
                <p class="claim-title">${escapeHtml(c.claim || '')}</p>
                <p class="claim-body">${escapeHtml(c.reasoning || '')}</p>
              </div>`
              )
              .join('')}
            ${
              Array.isArray(r.aiAnalysis.redFlags) && r.aiAnalysis.redFlags.length
                ? `<div class="redflags"><strong>AI-Detected Red Flags:</strong><ul>${r.aiAnalysis.redFlags.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul></div>`
                : ''
            }
          </section>`
        : '';

    const channelRows = (r.channels || [])
      .map(
        (ch) => `
        <tr>
          <td>${escapeHtml(ch.name)}</td>
          <td><span class="badge ${escapeHtml(ch.status)}">${escapeHtml(ch.status)}</span></td>
          <td>${ch.count}</td>
          <td>${ch.latencyMs} ms</td>
          <td>${escapeHtml(ch.note)}</td>
        </tr>`
      )
      .join('');

    const evRows = (r.evidence || [])
      .map(
        (ev) => `
        <tr>
          <td>
            <div class="ev-t">${escapeHtml(ev.title)}</div>
            <div class="ev-u">${escapeHtml(ev.url)}</div>
            ${ev.aiNote ? `<div class="ev-ai">AI: ${escapeHtml(ev.aiNote)}</div>` : ''}
          </td>
          <td>${escapeHtml(ev.source)}<div class="muted">${escapeHtml(ev.authorityTier)} (${ev.authorityScore})</div></td>
          <td><span class="badge ${escapeHtml(ev.stance)}">${escapeHtml(ev.stance)}</span></td>
          <td><strong>${ev.relevanceScore}%</strong></td>
          <td>${escapeHtml(ev.age)}</td>
        </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Verity Prism Forensic Report — ${escapeHtml(r.id)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; padding: 28px 34px; line-height: 1.45; }
    header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 20px; }
    h1 { margin: 0; font-size: 20px; letter-spacing: 0.08em; }
    .sub { font-size: 11px; color: #475569; margin-top: 3px; font-family: Consolas, monospace; }
    .meta-r { text-align: right; font-size: 11px; color: #475569; font-family: Consolas, monospace; }
    .hero { display: flex; gap: 18px; align-items: center; padding: 16px 18px; border-radius: 10px; background: ${toneBg}; border: 1px solid ${toneInk}33; margin-bottom: 18px; }
    .score-box { min-width: 96px; text-align: center; }
    .score-num { font-size: 38px; font-weight: 700; color: ${toneInk}; line-height: 1; font-family: Consolas, monospace; }
    .score-den { font-size: 11px; color: #475569; }
    .verdict { display: inline-block; padding: 3px 9px; border-radius: 4px; background: ${toneInk}; color: #fff; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; margin-bottom: 6px; }
    .summary { margin: 0; font-size: 13px; color: #1e293b; }
    section { margin-bottom: 20px; page-break-inside: avoid; }
    h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.1em; color: #334155; border-bottom: 1px solid #cbd5e1; padding-bottom: 5px; margin: 0 0 10px; font-family: Consolas, monospace; }
    .claim-quote { margin: 0; padding: 10px 14px; background: #f8fafc; border-left: 3px solid #0284c7; font-size: 13px; }
    .chips { font-size: 11px; color: #334155; margin-top: 8px; }
    .m-row { display: grid; grid-template-columns: 150px 1fr 56px; gap: 10px; align-items: center; margin-bottom: 7px; font-size: 12px; }
    .m-track { height: 7px; background: #e2e8f0; border-radius: 99px; overflow: hidden; }
    .m-fill { height: 100%; border-radius: 99px; }
    .m-val { text-align: right; font-family: Consolas, monospace; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { text-align: left; padding: 7px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    th { background: #f1f5f9; font-family: Consolas, monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #334155; }
    .ev-t { font-weight: 600; color: #0f172a; margin-bottom: 2px; }
    .ev-u { font-size: 9.5px; color: #64748b; word-break: break-all; }
    .ev-ai { font-size: 10px; color: #3f6212; margin-top: 3px; }
    .muted { color: #64748b; font-size: 10px; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 9.5px; font-weight: 700; text-transform: uppercase; font-family: Consolas, monospace; }
    .badge.corroborates, .badge.supported, .badge.live { background: #d1fae5; color: #065f46; }
    .badge.disputes, .badge.refuted, .badge.offline { background: #fee2e2; color: #991b1b; }
    .badge.context, .badge.unverified, .badge.empty { background: #e0f2fe; color: #075985; }
    .claim-box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; margin-bottom: 8px; background: #fff; }
    .claim-head { display: flex; justify-content: space-between; margin-bottom: 4px; }
    .claim-title { margin: 0 0 3px; font-weight: 600; font-size: 12.5px; }
    .claim-body { margin: 0; font-size: 11.5px; color: #334155; }
    .redflags { margin-top: 10px; padding: 10px 12px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; font-size: 11.5px; }
    .redflags ul { margin: 5px 0 0; padding-left: 18px; }
    footer { margin-top: 24px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
    @media print { body { padding: 14px 18px; } }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>VERITY PRISM</h1>
      <div class="sub">Multi-Channel Fake News &amp; Relevance Verification Report</div>
    </div>
    <div class="meta-r">
      <div>Scan ID: ${escapeHtml(r.id)}</div>
      <div>${escapeHtml(new Date(r.timestamp).toLocaleString())}</div>
      <div>Engine: ${escapeHtml(engLabel)}</div>
    </div>
  </header>

  <div class="hero">
    <div class="score-box">
      <div class="score-num">${r.verityScore}</div>
      <div class="score-den">/ 100 VERITY</div>
    </div>
    <div>
      <div class="verdict">${escapeHtml(r.verdict.label)}</div>
      <p class="summary">${escapeHtml(r.summary)}</p>
    </div>
  </div>

  <section>
    <h2>Submitted Claim &amp; Extracted Signals</h2>
    <p class="claim-quote">${escapeHtml(r.input)}</p>
    <div class="chips">
      <strong>Query:</strong> ${escapeHtml(r.searchQuery || '—')} &nbsp;|&nbsp;
      <strong>Entities:</strong> ${escapeHtml((r.features?.entities || []).join(', ') || 'None')} &nbsp;|&nbsp;
      <strong>Linguistic Flags:</strong> ${r.linguistics?.flagsCount || 0} &nbsp;|&nbsp;
      <strong>Evidence:</strong> ${r.counts.totalEvidence} items (${r.counts.corroborates} corroborates, ${r.counts.disputes} disputes, ${r.counts.context} context)
    </div>
  </section>

  <section>
    <h2>5-Axis Forensic Breakdown</h2>
    ${metricRows}
  </section>

  ${claimsHtml}

  <section>
    <h2>Cloud Channel Telemetry</h2>
    <table>
      <thead><tr><th>Channel</th><th>Status</th><th>Items</th><th>Latency</th><th>Note</th></tr></thead>
      <tbody>${channelRows}</tbody>
    </table>
  </section>

  <section style="page-break-inside: auto;">
    <h2>Cross-Channel Evidence Ledger (${r.evidence.length})</h2>
    <table>
      <thead><tr><th>Title &amp; URL</th><th>Source &amp; Tier</th><th>Stance</th><th>Relevance</th><th>Age</th></tr></thead>
      <tbody>${evRows || '<tr><td colspan="5">No live evidence items recorded.</td></tr>'}</tbody>
    </table>
  </section>

  <footer>
    <span>Generated by Verity Prism</span>
    <span>Always verify critical claims directly with primary Tier-1 sources.</span>
  </footer>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`;

    const win = window.open('', '_blank');
    if (!win) {
      el.formError.textContent = 'Popup blocked! Allow popups for localhost:3456 to export PDF.';
      el.formError.hidden = false;
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  el.btnExportPdf.addEventListener('click', exportPdfReport);

  el.btnExport.addEventListener('click', () => {
    if (!state.currentResult) return;
    const blob = new Blob([JSON.stringify(state.currentResult, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `verity-prism-report-${state.currentResult.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  function openHistory() {
    renderHistoryDrawer();
    el.drawerBackdrop.hidden = false;
    el.historyDrawer.hidden = false;
  }

  function closeHistory() {
    el.drawerBackdrop.hidden = true;
    el.historyDrawer.hidden = true;
  }

  el.btnHistory.addEventListener('click', openHistory);
  el.btnCloseHistory.addEventListener('click', closeHistory);
  el.drawerBackdrop.addEventListener('click', closeHistory);

  el.historyList.addEventListener('click', (e) => {
    const btn = e.target.closest('.history-item');
    if (!btn) return;
    const idx = Number(btn.getAttribute('data-idx'));
    const chosen = state.history[idx];
    if (chosen) {
      el.input.value = chosen.input;
      el.charCounter.textContent = `${chosen.input.length} chars`;
      renderResult(chosen);
      closeHistory();
    }
  });

  el.btnClearHistory.addEventListener('click', () => {
    state.history = [];
    localStorage.removeItem(STORAGE_KEY);
    el.historyCount.textContent = '0';
    renderHistoryDrawer();
  });

  function openNvidiaModal() {
    el.nvEnabledToggle.checked = state.nvidia.enabled;
    el.nvSessionOnlyToggle.checked = Boolean(state.nvidia.sessionOnly);
    el.nvApiKeyInput.value = state.nvidia.apiKey;
    el.nvModelSelect.value = state.nvidia.model;
    el.btnRemoveNvidia.hidden = !state.nvidia.apiKey;
    el.nvEnvNote.textContent = state.nvidia.envConfigured
      ? 'Server env var NVIDIA_API_KEY is detected — leave blank to use it.'
      : 'Get a free developer key at build.nvidia.com';
    el.nvTestResult.hidden = true;
    el.nvidiaModalBackdrop.hidden = false;
    el.nvidiaModal.hidden = false;
  }

  function closeNvidiaModal() {
    el.nvidiaModalBackdrop.hidden = true;
    el.nvidiaModal.hidden = true;
  }

  el.btnNvidia.addEventListener('click', openNvidiaModal);
  el.btnCloseNvidia.addEventListener('click', closeNvidiaModal);
  el.nvidiaModalBackdrop.addEventListener('click', closeNvidiaModal);

  el.btnRemoveNvidia.addEventListener('click', removeNvidiaKey);

  el.nvApiKeyInput.addEventListener('input', () => {
    el.btnRemoveNvidia.hidden = !el.nvApiKeyInput.value.trim() && !state.nvidia.apiKey;
  });

  el.btnSaveNvidia.addEventListener('click', () => {
    saveNvidiaConfig();
    closeNvidiaModal();
  });

  el.btnTestNvidia.addEventListener('click', async () => {
    const apiKey = el.nvApiKeyInput.value.trim();
    const model = el.nvModelSelect.value;
    el.btnTestNvidia.disabled = true;
    el.btnTestNvidia.textContent = 'Testing...';
    el.nvTestResult.hidden = false;
    el.nvTestResult.className = 'nv-test-result';
    el.nvTestResult.textContent = 'Connecting to integrate.api.nvidia.com...';
    try {
      const res = await fetch('/api/nvidia-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKey || undefined, model }),
      });
      const data = await res.json();
      if (data.ok) {
        el.nvTestResult.className = 'nv-test-result ok';
        el.nvTestResult.textContent = `Connected! ${data.model} responded in ${data.latencyMs}ms.`;
      } else {
        el.nvTestResult.className = 'nv-test-result err';
        el.nvTestResult.textContent = `Failed: ${data.error || 'Unknown error'}`;
      }
    } catch (err) {
      el.nvTestResult.className = 'nv-test-result err';
      el.nvTestResult.textContent = `Failed: ${err.message}`;
    } finally {
      el.btnTestNvidia.disabled = false;
      el.btnTestNvidia.textContent = 'Test Connection';
    }
  });

  // Init
  loadHistory();
  loadNvidiaConfig();
  checkHealth();
})();
