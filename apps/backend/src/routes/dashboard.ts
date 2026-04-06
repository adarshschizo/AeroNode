import type { FastifyPluginAsync, FastifyReply } from "fastify";

const page = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AeroGrid Dashboard</title>
  <style>
    :root {
      --bg: #07141a;
      --bg-soft: #0d2028;
      --panel: rgba(10, 24, 31, 0.92);
      --panel-2: rgba(13, 31, 39, 0.9);
      --line: rgba(182, 214, 220, 0.16);
      --ink: #eff7f8;
      --muted: #96abb0;
      --accent: #60e0b2;
      --accent-2: #8fb4ff;
      --warn: #f2b36a;
      --critical: #ff6b6b;
      --shadow: 0 22px 60px rgba(0, 0, 0, 0.35);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      color: var(--ink);
      font-family: "Segoe UI", "Trebuchet MS", sans-serif;
      background:
        radial-gradient(circle at top left, rgba(96, 224, 178, 0.18), transparent 28%),
        radial-gradient(circle at top right, rgba(143, 180, 255, 0.18), transparent 30%),
        linear-gradient(180deg, #061116, #0a1a20 55%, #081319);
      min-height: 100vh;
    }
    .wrap { max-width: 1480px; margin: 0 auto; padding: 24px; }
    .hero {
      display: flex; align-items: flex-start; justify-content: space-between; gap: 18px;
      padding: 24px; border: 1px solid var(--line); border-radius: 24px;
      background: linear-gradient(135deg, rgba(13, 32, 40, 0.95), rgba(7, 20, 26, 0.92));
      box-shadow: var(--shadow);
    }
    .hero h1 { margin: 0; font-size: 36px; letter-spacing: -0.03em; }
    .hero p { margin: 8px 0 0; color: var(--muted); max-width: 820px; line-height: 1.5; }
    .hero-meta { text-align: right; color: var(--muted); font-size: 13px; }
    .persona-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
    .persona {
      border: 1px solid var(--line); border-radius: 999px; padding: 8px 14px;
      background: rgba(255, 255, 255, 0.03); color: var(--ink); cursor: pointer;
    }
    .persona.active { background: linear-gradient(135deg, rgba(96, 224, 178, 0.22), rgba(143, 180, 255, 0.18)); border-color: rgba(96, 224, 178, 0.5); }
    .toolbar {
      display: grid; grid-template-columns: 1.1fr 0.9fr 0.9fr 0.7fr 0.7fr 0.7fr auto auto; gap: 10px;
      margin: 18px 0 20px;
    }
    .toolbar input, .toolbar button, .toolbar select {
      width: 100%; padding: 12px 14px; border-radius: 14px; border: 1px solid var(--line);
      background: rgba(255, 255, 255, 0.04); color: var(--ink); font-size: 14px;
    }
    .toolbar button { cursor: pointer; background: linear-gradient(135deg, rgba(96, 224, 178, 0.22), rgba(143, 180, 255, 0.22)); }
    .toolbar button:hover { border-color: rgba(96, 224, 178, 0.45); }
    .stats { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 12px; }
    .stat {
      background: linear-gradient(180deg, rgba(13, 32, 40, 0.95), rgba(9, 20, 26, 0.95));
      border: 1px solid var(--line); border-radius: 20px; padding: 16px; min-height: 108px;
      box-shadow: var(--shadow);
    }
    .stat .label { color: var(--muted); text-transform: uppercase; letter-spacing: 0.08em; font-size: 11px; }
    .stat .value { margin-top: 10px; font-size: 30px; font-weight: 700; }
    .stat .note { margin-top: 8px; color: var(--muted); font-size: 12px; line-height: 1.4; }
    .grid { display: grid; grid-template-columns: 1.25fr 0.75fr; gap: 14px; margin-top: 14px; }
    .panel {
      background: var(--panel); border: 1px solid var(--line); border-radius: 22px; padding: 16px;
      box-shadow: var(--shadow);
    }
    .panel h2 { margin: 0 0 8px; font-size: 18px; }
    .panel .sub { margin: 0 0 12px; color: var(--muted); font-size: 13px; }
    .map-shell { display: grid; grid-template-columns: 1fr 280px; gap: 14px; align-items: stretch; }
    svg#map { width: 100%; height: 480px; background: linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.02)); border-radius: 18px; border: 1px solid var(--line); }
    .legend { display: grid; gap: 10px; align-content: start; }
    .legend-card { padding: 14px; border-radius: 16px; background: var(--panel-2); border: 1px solid var(--line); }
    .legend-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 13px; padding: 4px 0; color: var(--muted); }
    .chip { display: inline-flex; align-items: center; gap: 6px; border-radius: 999px; padding: 6px 10px; font-size: 12px; color: #07141a; font-weight: 700; }
    .chip.low { background: #7be6b8; }
    .chip.moderate { background: #f9cf6f; }
    .chip.high { background: #ff9f68; }
    .chip.severe { background: #ff7b7b; }
    .table-wrap { overflow: auto; border-radius: 18px; border: 1px solid var(--line); }
    table { width: 100%; border-collapse: collapse; min-width: 720px; background: rgba(255,255,255,0.02); }
    th, td { padding: 12px 10px; text-align: left; font-size: 13px; border-bottom: 1px solid rgba(255,255,255,0.06); }
    th { position: sticky; top: 0; background: rgba(6, 17, 22, 0.96); color: #b6cdd3; text-transform: uppercase; letter-spacing: 0.06em; font-size: 11px; }
    .row-low { color: #7be6b8; }
    .row-moderate { color: #f9cf6f; }
    .row-high { color: #ff9f68; }
    .row-severe { color: #ff7b7b; }
    .split { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 14px; }
    .list { display: grid; gap: 10px; }
    .item {
      padding: 12px 14px; border-radius: 16px; border: 1px solid var(--line); background: rgba(255,255,255,0.03);
      display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
    }
    .item strong { display: block; margin-bottom: 4px; }
    .item span { color: var(--muted); font-size: 12px; }
    .chart { width: 100%; height: 210px; border-radius: 18px; border: 1px solid var(--line); background: rgba(255,255,255,0.02); }
    .footer { margin: 14px 0 6px; color: var(--muted); font-size: 12px; }
    @media (max-width: 1280px) {
      .stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .toolbar { grid-template-columns: 1fr 1fr 1fr 1fr; }
      .grid, .split, .map-shell { grid-template-columns: 1fr; }
    }
    @media (max-width: 760px) {
      .wrap { padding: 16px; }
      .hero { flex-direction: column; }
      .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .toolbar { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <section class="hero">
      <div>
        <h1>AeroGrid Dashboard</h1>
        <p id="heroCopy">City, industrial, and operator views over settlement state, geospatial hotspots, SLA posture, and review queues.</p>
        <div class="persona-row" id="personaRow">
          <button class="persona active" data-persona="city">City</button>
          <button class="persona" data-persona="industrial">Industrial</button>
          <button class="persona" data-persona="operator">Operator</button>
        </div>
      </div>
      <div class="hero-meta">
        <div id="lastUpdated">Not loaded</div>
        <div id="tileMeta">Map payload idle</div>
      </div>
    </section>

    <section class="toolbar">
      <input id="apiKey" type="password" placeholder="x-api-key" />
      <input id="jwtToken" type="password" placeholder="JWT token for privileged actions" />
      <input id="zoneId" type="text" value="industrial-west-2" placeholder="zoneId for trends" />
      <input id="windowMinutes" type="number" min="15" max="1440" value="60" />
      <input id="slaWindowMinutes" type="number" min="60" max="1440" value="1440" />
      <select id="reportFormat">
        <option value="json">json</option>
        <option value="csv">csv</option>
        <option value="pdf">pdf</option>
      </select>
      <button id="refresh">Refresh</button>
      <button id="exportReport">Export report</button>
    </section>

    <section class="stats">
      <article class="stat"><div class="label">Anchored</div><div class="value" id="anchored">-</div><div class="note" id="anchoredNote">Proofs anchored on chain.</div></article>
      <article class="stat"><div class="label">Pending</div><div class="value" id="pending">-</div><div class="note" id="pendingNote">Awaiting worker submission.</div></article>
      <article class="stat"><div class="label">Quarantined</div><div class="value" id="quarantined">-</div><div class="note" id="quarantinedNote">Failed proofs held for review.</div></article>
      <article class="stat"><div class="label">Zones</div><div class="value" id="zoneCount">-</div><div class="note" id="zoneNote">Operational clusters in view.</div></article>
      <article class="stat"><div class="label">SLA Breaches</div><div class="value" id="breaches">-</div><div class="note" id="breachNote">Zones below target tier.</div></article>
      <article class="stat"><div class="label">Alerts</div><div class="value" id="alerts">-</div><div class="note" id="alertNote">Recent operator alerts.</div></article>
    </section>

    <section class="grid">
      <div class="panel">
        <h2>Geospatial Overview</h2>
        <p class="sub">Vector-ready zone payloads rendered as a scatter map using live centroids and risk bands.</p>
        <div class="map-shell">
          <svg id="map" viewBox="0 0 1200 760" preserveAspectRatio="none"></svg>
          <div class="legend">
            <div class="legend-card">
              <div class="legend-row"><span>Persona</span><strong id="personaLabel">City</strong></div>
              <div class="legend-row"><span>Focus</span><strong id="personaFocus">Exposure hotspots</strong></div>
              <div class="legend-row"><span>Map payload</span><strong id="featureCount">0 features</strong></div>
              <div class="legend-row"><span>Window</span><strong id="mapWindow">60 min</strong></div>
            </div>
            <div class="legend-card">
              <div class="legend-row"><span class="chip low">Low</span><span>Stable</span></div>
              <div class="legend-row"><span class="chip moderate">Moderate</span><span>Watchlist</span></div>
              <div class="legend-row"><span class="chip high">High</span><span>Escalate</span></div>
              <div class="legend-row"><span class="chip severe">Severe</span><span>Immediate response</span></div>
            </div>
          </div>
        </div>
      </div>

      <div class="panel">
        <h2>SLA Policy</h2>
        <p class="sub">Targets from the policy engine, matched against the current zone snapshot.</p>
        <div class="list" id="policyList"></div>
        <div class="footer" id="policySummary">Policy summary pending.</div>
      </div>
    </section>

    <section class="split">
      <div class="panel">
        <h2>Zone Risk Table</h2>
        <p class="sub">Operational zone summaries used for dashboard and map rendering.</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Zone</th><th>PM2.5</th><th>NO2</th><th>Uptime</th><th>Calibration</th><th>Risk</th>
              </tr>
            </thead>
            <tbody id="zonesBody"></tbody>
          </table>
        </div>
      </div>
      <div class="panel">
        <h2>SLA Assessments</h2>
        <p class="sub">Compliance posture across bronze, silver, and gold service tiers.</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Zone</th><th>Tier</th><th>Severity</th><th>Reasons</th>
              </tr>
            </thead>
            <tbody id="slaBody"></tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="split">
      <div class="panel">
        <h2>Alert Timeline</h2>
        <p class="sub">Recent low-quality and high-PM2.5 activity over the last three hours.</p>
        <svg class="chart" id="alertChart" viewBox="0 0 800 220" preserveAspectRatio="none"></svg>
      </div>
      <div class="panel">
        <h2>Operator Alerts</h2>
        <p class="sub">Live alerts with severity and device context.</p>
        <div class="list" id="alertsList"></div>
      </div>
    </section>

    <div class="footer">AeroGrid dashboard loads live API data and keeps the policy engine, map payloads, and operational metrics in one place.</div>
  </div>

  <script>
    const personaCopy = {
      city: {
        label: 'City',
        focus: 'Exposure hotspots',
        copy: 'City view emphasizes public exposure, hotspot control, and compliance posture across the most sensitive zones.'
      },
      industrial: {
        label: 'Industrial',
        focus: 'Incident readiness',
        copy: 'Industrial view emphasizes response windows, risk bands, and operational continuity around emission-heavy assets.'
      },
      operator: {
        label: 'Operator',
        focus: 'Fleet health',
        copy: 'Operator view emphasizes uptime, calibration freshness, and review queues for proof release and SLA handling.'
      }
    };

    function headers(apiKey, jwtToken) {
      const base = { 'x-api-key': apiKey };
      if (jwtToken) {
        base.Authorization = 'Bearer ' + jwtToken;
      }
      return base;
    }

    async function fetchJson(path, apiKey, jwtToken) {
      const res = await fetch(path, { headers: headers(apiKey, jwtToken) });
      if (!res.ok) {
        throw new Error(path + ' -> ' + res.status);
      }
      return res.json();
    }

    async function postJson(path, apiKey, jwtToken, body) {
      const res = await fetch(path, {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, headers(apiKey, jwtToken)),
        body: JSON.stringify(body || {})
      });
      if (!res.ok) {
        throw new Error(path + ' -> ' + res.status);
      }
      return res.json();
    }

    function byId(id) { return document.getElementById(id); }

    function pct(value) {
      return (value * 100).toFixed(1) + '%';
    }

    function badgeClass(riskBand) {
      if (riskBand === 'severe') return 'severe';
      if (riskBand === 'high') return 'high';
      if (riskBand === 'moderate') return 'moderate';
      return 'low';
    }

    function drawMap(features) {
      const svg = byId('map');
      if (!svg) return;
      const width = 1200;
      const height = 760;
      const grid = [];
      for (let row = 0; row <= 8; row += 1) {
        const y = (height / 8) * row;
        grid.push("<line x1='0' y1='" + y + "' x2='" + width + "' y2='" + y + "' stroke='rgba(255,255,255,0.05)' stroke-width='1'/>");
      }
      for (let col = 0; col <= 12; col += 1) {
        const x = (width / 12) * col;
        grid.push("<line x1='" + x + "' y1='0' x2='" + x + "' y2='" + height + "' stroke='rgba(255,255,255,0.05)' stroke-width='1'/>");
      }

      const circles = (features || []).map((feature) => {
        const coords = feature.geometry.coordinates;
        const properties = feature.properties || {};
        const x = ((coords[0] + 180) / 360) * width;
        const y = ((90 - coords[1]) / 180) * height;
        const fill = properties.riskBand === 'severe' ? '#ff7b7b' : properties.riskBand === 'high' ? '#ff9f68' : properties.riskBand === 'moderate' ? '#f9cf6f' : '#7be6b8';
        const radius = 8 + Math.min(18, (properties.hotspotIndex || 0) * 12);
        return "<g><circle cx='" + x.toFixed(1) + "' cy='" + y.toFixed(1) + "' r='" + radius.toFixed(1) + "' fill='" + fill + "' fill-opacity='0.28' stroke='" + fill + "' stroke-width='3'/><text x='" + (x + radius + 6).toFixed(1) + "' y='" + (y + 4).toFixed(1) + "' fill='#eaf5f7' font-size='13'>" + properties.zoneId + "</text></g>";
      }).join('');

      svg.innerHTML = grid.join('') + circles;
    }

    function drawPolyline(svgId, points, colorA, colorB) {
      const svg = byId(svgId);
      if (!svg) return;
      if (!points || points.length === 0) {
        svg.innerHTML = '';
        return;
      }
      const width = 800;
      const height = 220;
      const padX = 38;
      const padY = 18;
      const values = points.flatMap((point) => [point.a, point.b]);
      const max = Math.max(1, Math.max.apply(null, values));
      const span = Math.max(1, max);
      function build(selector) {
        return points.map((point, index) => {
          const value = selector === 'a' ? point.a : point.b;
          const x = padX + (index / Math.max(1, points.length - 1)) * (width - padX * 2);
          const y = height - padY - ((value / span)) * (height - padY * 2);
          return x.toFixed(1) + ',' + y.toFixed(1);
        }).join(' ');
      }
      const yAxis = "<line x1='" + padX + "' y1='" + padY + "' x2='" + padX + "' y2='" + (height - padY) + "' stroke='rgba(255,255,255,0.16)' stroke-width='1'/>";
      const xAxis = "<line x1='" + padX + "' y1='" + (height - padY) + "' x2='" + (width - padX) + "' y2='" + (height - padY) + "' stroke='rgba(255,255,255,0.16)' stroke-width='1'/>";
      const lineA = "<polyline fill='none' stroke='" + colorA + "' stroke-width='3' points='" + build('a') + "'/>";
      const lineB = "<polyline fill='none' stroke='" + colorB + "' stroke-width='3' points='" + build('b') + "'/>";
      svg.innerHTML = yAxis + xAxis + lineA + lineB;
    }

    function renderPersona(persona) {
      const config = personaCopy[persona] || personaCopy.city;
      byId('personaLabel').textContent = config.label;
      byId('personaFocus').textContent = config.focus;
      byId('heroCopy').textContent = config.copy;
      document.querySelectorAll('.persona').forEach((button) => {
        button.classList.toggle('active', button.dataset.persona === persona);
      });
    }

    async function load() {
      const apiKey = byId('apiKey').value;
      const jwtToken = byId('jwtToken').value;
      const zoneId = byId('zoneId').value || 'industrial-west-2';
      const windowMinutes = Number(byId('windowMinutes').value || 60);
      const slaWindowMinutes = Number(byId('slaWindowMinutes').value || 1440);
      if (!apiKey) {
        alert('Enter x-api-key first.');
        return;
      }

      const [settlement, zones, alerts, trend, mapPayload, sla, alertTimeline] = await Promise.all([
        fetchJson('/v1/settlement/status', apiKey, jwtToken),
        fetchJson('/v1/analytics/zones?windowMinutes=' + windowMinutes, apiKey, jwtToken),
        fetchJson('/v1/alerts/operator?windowMinutes=60', apiKey, jwtToken),
        fetchJson('/v1/analytics/zones/trends?zoneId=' + encodeURIComponent(zoneId) + '&hours=24&bucketMinutes=60', apiKey, jwtToken),
        fetchJson('/v1/maps/zones?windowMinutes=' + windowMinutes, apiKey, jwtToken),
        fetchJson('/v1/sla/assessments?windowMinutes=' + slaWindowMinutes, apiKey, jwtToken),
        fetchJson('/v1/alerts/timeline?windowMinutes=180&bucketMinutes=15', apiKey, jwtToken)
      ]);

      byId('anchored').textContent = settlement.anchored;
      byId('pending').textContent = settlement.pending;
      byId('quarantined').textContent = settlement.quarantined || 0;
      byId('zoneCount').textContent = zones.zoneCount || (zones.zones || []).length;
      byId('breaches').textContent = sla.summary ? sla.summary.breachedZones : 0;
      byId('alerts').textContent = alerts.total || (alerts.alerts || []).length;
      byId('lastUpdated').textContent = 'Updated ' + new Date().toLocaleString();
      byId('tileMeta').textContent = (mapPayload.featureCount || 0) + ' map features in payload';
      byId('featureCount').textContent = (mapPayload.featureCount || 0) + ' features';
      byId('mapWindow').textContent = windowMinutes + ' min';

      const zonesRows = (mapPayload.features || []).map((feature) => {
        const p = feature.properties;
        const risk = badgeClass(p.riskBand);
        return '<tr><td>' + p.zoneId + '</td><td>' + p.averages.pm25 + '</td><td>' + p.averages.no2 + '</td><td>' + pct(p.uptimePercent) + '</td><td>' + pct(p.calibrationCompliancePercent) + '</td><td><span class="chip ' + risk + '">' + p.riskBand + '</span></td></tr>';
      }).join('');
      byId('zonesBody').innerHTML = zonesRows || '<tr><td colspan="6">No zones in view</td></tr>';

      const slaRows = (sla.assessments || []).map((assessment) => {
        const tier = assessment.recommendedTier;
        const severityClass = assessment.breachSeverity === 1 ? 'row-severe' : assessment.breachSeverity === 2 ? 'row-high' : assessment.breachSeverity === 3 ? 'row-moderate' : 'row-low';
        const reasons = assessment.breachReasons && assessment.breachReasons.length > 0 ? assessment.breachReasons.join('; ') : 'Compliant';
        return '<tr class="' + severityClass + '"><td>' + assessment.zoneId + '</td><td>' + tier + '</td><td>' + assessment.breachSeverity + '</td><td>' + reasons + '</td></tr>';
      }).join('');
      byId('slaBody').innerHTML = slaRows || '<tr><td colspan="4">No SLA assessments</td></tr>';

      const policyItems = (sla.policies || []).map((policy) => {
        return '<div class="item"><div><strong>' + policy.tier.toUpperCase() + '</strong><span>Uptime ' + pct(policy.uptimeMin) + ' | completeness ' + pct(policy.dataCompletenessMin) + ' | calibration ' + pct(policy.calibrationComplianceMin) + '</span></div><span>' + policy.responseMinutes + ' min response</span></div>';
      }).join('');
      byId('policyList').innerHTML = policyItems;
      byId('policySummary').textContent = 'Zones evaluated: ' + sla.summary.totalZones + ' | compliant: ' + sla.summary.compliantZones + ' | breached: ' + sla.summary.breachedZones;

      const alertRows = (alerts.alerts || []).slice(0, 8).map((alert) => {
        return '<div class="item"><div><strong>' + alert.code + '</strong><span>' + alert.deviceId + ' • ' + alert.zoneId + '</span></div><span class="chip ' + (alert.severity === 'critical' ? 'severe' : 'moderate') + '">' + alert.severity + '</span></div>';
      }).join('');
      byId('alertsList').innerHTML = alertRows || '<div class="item"><div><strong>No alerts</strong><span>Operator stream is quiet</span></div><span class="chip low">ok</span></div>';

      drawMap(mapPayload.features || []);
      drawPolyline(
        'alertChart',
        (alertTimeline.points || []).map((point) => ({ a: point.lowQualityCount, b: point.highPm25Count })),
        '#f2b36a',
        '#ff6b6b'
      );
    }

    document.querySelectorAll('.persona').forEach((button) => {
      button.addEventListener('click', () => renderPersona(button.dataset.persona));
    });

    byId('refresh').addEventListener('click', () => {
      load().catch((error) => alert(error.message));
    });

    byId('exportReport').addEventListener('click', async () => {
      try {
        const apiKey = byId('apiKey').value;
        const jwtToken = byId('jwtToken').value;
        const format = byId('reportFormat').value;
        const result = await postJson('/v1/reports/export', apiKey, jwtToken, { format: format });
        alert('Report exported: ' + result.path);
      } catch (error) {
        alert(error.message);
      }
    });

    renderPersona('city');
    load().catch((error) => {
      alert(error.message);
    });
  </script>
</body>
</html>`;

export const dashboardRoutes: FastifyPluginAsync = async (app) => {
  app.get("/", async (_request: unknown, reply: FastifyReply) => {
    return reply.type("text/html").send(page);
  });

  app.get("/dashboard", async (_request: unknown, reply: FastifyReply) => {
    return reply.type("text/html").send(page);
  });
};
