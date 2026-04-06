import type { FastifyPluginAsync } from "fastify";

const page = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AeroGrid Ops Panel</title>
  <style>
    :root {
      --bg: #f0f5f2;
      --panel: #ffffff;
      --ink: #0f1f17;
      --muted: #5a6b61;
      --accent: #0a7a4b;
      --warn: #b7791f;
      --critical: #c53030;
      --info: #1f4bb7;
      --ring: #dbe6df;
    }
    body { margin: 0; font-family: "Segoe UI", "Trebuchet MS", sans-serif; background: linear-gradient(180deg, #eef7f1, #f8f4ec); color: var(--ink); }
    .wrap { max-width: 1100px; margin: 0 auto; padding: 20px; }
    .hero { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
    .hero h1 { margin: 0; font-size: 28px; }
    .hero p { margin: 4px 0 0; color: var(--muted); }
    .controls { display: grid; grid-template-columns: 1fr 180px 120px 160px; gap: 10px; margin: 20px 0; }
    .controls input, .controls button { padding: 10px 12px; border-radius: 10px; border: 1px solid var(--ring); font-size: 14px; }
    .controls button { background: var(--accent); color: white; border: none; cursor: pointer; }
    .cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .card { background: var(--panel); border: 1px solid var(--ring); border-radius: 12px; padding: 12px; }
    .label { color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; }
    .value { font-size: 24px; font-weight: 700; margin-top: 6px; }
    .grid { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 12px; margin-top: 12px; }
    .chart-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 12px; }
    table { width: 100%; border-collapse: collapse; background: var(--panel); border: 1px solid var(--ring); border-radius: 12px; overflow: hidden; }
    th, td { padding: 10px; border-bottom: 1px solid #eef2ef; text-align: left; font-size: 13px; }
    th { background: #f7fbf8; color: var(--muted); font-weight: 600; }
    .pill { padding: 2px 8px; border-radius: 999px; font-size: 11px; color: white; display: inline-block; }
    .critical { background: var(--critical); }
    .warning { background: var(--warn); }
    .ok { background: var(--accent); }
    .info { background: var(--info); }
    .chart-card { background: var(--panel); border: 1px solid var(--ring); border-radius: 12px; padding: 12px; }
    .chart-title { font-size: 13px; color: var(--muted); margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.06em; }
    svg { width: 100%; height: 200px; background: #fbfdfc; border: 1px solid #eef2ef; border-radius: 8px; }
    .foot { color: var(--muted); font-size: 12px; margin-top: 10px; }
    @media (max-width: 860px) {
      .cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .grid { grid-template-columns: 1fr; }
      .chart-grid { grid-template-columns: 1fr; }
      .controls { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      <div>
        <h1>AeroGrid Operations Panel</h1>
        <p>Settlement health, operator alerts, and top zone hotspots</p>
      </div>
      <div id="updated" class="foot">Not loaded</div>
    </div>

    <div class="controls">
      <input id="apiKey" type="password" placeholder="x-api-key" />
      <input id="zoneId" type="text" placeholder="zoneId for trends" value="industrial-west-2" />
      <input id="reportFormat" type="text" placeholder="report format" value="json" />
      <button id="refresh">Refresh</button>
    </div>

    <section class="cards">
      <article class="card"><div class="label">Anchored</div><div id="anchored" class="value">-</div></article>
      <article class="card"><div class="label">Pending</div><div id="pending" class="value">-</div></article>
      <article class="card"><div class="label">Failed</div><div id="failed" class="value">-</div></article>
      <article class="card"><div class="label">Quarantined</div><div id="quarantined" class="value">-</div></article>
    </section>

    <section class="grid">
      <div>
        <table>
          <thead><tr><th>Zone</th><th>PM2.5</th><th>NO2</th><th>Hotspot</th><th>Risk</th></tr></thead>
          <tbody id="zonesBody"></tbody>
        </table>
      </div>
      <div>
        <table>
          <thead><tr><th>Severity</th><th>Code</th><th>Device</th><th>Zone</th></tr></thead>
          <tbody id="alertsBody"></tbody>
        </table>
      </div>
    </section>

    <section class="chart-grid">
      <div class="chart-card">
        <div class="chart-title">Zone Hotspot Trend (24h)</div>
        <svg id="trendChart" viewBox="0 0 800 220" preserveAspectRatio="none"></svg>
      </div>
      <div class="chart-card">
        <div class="chart-title">Alert Timeline (Low Quality vs High PM2.5)</div>
        <svg id="alertChart" viewBox="0 0 800 220" preserveAspectRatio="none"></svg>
      </div>
    </section>

    <div class="foot">Trend samples loaded: <span id="trendCount">0</span> | Report export path: <span id="reportPath">-</span></div>
  </div>

  <script>
    async function fetchJson(path, apiKey) {
      const res = await fetch(path, { headers: { "x-api-key": apiKey } });
      if (!res.ok) {
        throw new Error(path + " -> " + res.status);
      }
      return res.json();
    }

    function text(id, value) {
      const el = document.getElementById(id);
      if (el) el.textContent = String(value);
    }

    function row(cells) {
      return "<tr>" + cells.map((c) => "<td>" + c + "</td>").join("") + "</tr>";
    }

    function drawPolyline(svgId, points, color) {
      const svg = document.getElementById(svgId);
      if (!svg) return;
      if (!points || points.length === 0) {
        svg.innerHTML = "";
        return;
      }

      const width = 800;
      const height = 220;
      const padX = 36;
      const padY = 18;
      const values = points.map((p) => p.value);
      const min = Math.min.apply(null, values);
      const max = Math.max.apply(null, values);
      const span = Math.max(1, max - min);

      const coords = points.map((p, i) => {
        const x = padX + (i / Math.max(1, points.length - 1)) * (width - padX * 2);
        const y = height - padY - ((p.value - min) / span) * (height - padY * 2);
        return x.toFixed(1) + "," + y.toFixed(1);
      }).join(" ");

      const yAxis = "<line x1='" + padX + "' y1='" + padY + "' x2='" + padX + "' y2='" + (height - padY) + "' stroke='#cfdad3' stroke-width='1'/>";
      const xAxis = "<line x1='" + padX + "' y1='" + (height - padY) + "' x2='" + (width - padX) + "' y2='" + (height - padY) + "' stroke='#cfdad3' stroke-width='1'/>";
      const line = "<polyline fill='none' stroke='" + color + "' stroke-width='3' points='" + coords + "'/>";
      svg.innerHTML = yAxis + xAxis + line;
    }

    function drawDualPolyline(svgId, pointsA, colorA, pointsB, colorB) {
      const svg = document.getElementById(svgId);
      if (!svg) return;
      const points = (pointsA || []).map((p, i) => ({ a: p.value, b: (pointsB[i] ? pointsB[i].value : 0) }));
      if (points.length === 0) {
        svg.innerHTML = "";
        return;
      }

      const width = 800;
      const height = 220;
      const padX = 36;
      const padY = 18;
      const values = [];
      points.forEach((p) => { values.push(p.a); values.push(p.b); });
      const min = 0;
      const max = Math.max(1, Math.max.apply(null, values));
      const span = Math.max(1, max - min);

      function build(selector) {
        return points.map((p, i) => {
          const value = selector === "a" ? p.a : p.b;
          const x = padX + (i / Math.max(1, points.length - 1)) * (width - padX * 2);
          const y = height - padY - ((value - min) / span) * (height - padY * 2);
          return x.toFixed(1) + "," + y.toFixed(1);
        }).join(" ");
      }

      const yAxis = "<line x1='" + padX + "' y1='" + padY + "' x2='" + padX + "' y2='" + (height - padY) + "' stroke='#cfdad3' stroke-width='1'/>";
      const xAxis = "<line x1='" + padX + "' y1='" + (height - padY) + "' x2='" + (width - padX) + "' y2='" + (height - padY) + "' stroke='#cfdad3' stroke-width='1'/>";
      const lineA = "<polyline fill='none' stroke='" + colorA + "' stroke-width='3' points='" + build("a") + "'/>";
      const lineB = "<polyline fill='none' stroke='" + colorB + "' stroke-width='3' points='" + build("b") + "'/>";
      svg.innerHTML = yAxis + xAxis + lineA + lineB;
    }

    async function exportReport(apiKey, format) {
      const res = await fetch("/v1/reports/export", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey
        },
        body: JSON.stringify({ format: format })
      });
      if (!res.ok) {
        throw new Error("report export -> " + res.status);
      }
      return res.json();
    }

    async function load() {
      const apiKey = document.getElementById("apiKey").value;
      const zoneId = document.getElementById("zoneId").value || "industrial-west-2";
      if (!apiKey) {
        alert("Enter x-api-key first.");
        return;
      }

      const reportFormat = (document.getElementById("reportFormat").value || "json").toLowerCase();

      const [settlement, zones, alerts, trend, alertTimeline, reportExport] = await Promise.all([
        fetchJson("/v1/settlement/status", apiKey),
        fetchJson("/v1/analytics/zones?windowMinutes=60", apiKey),
        fetchJson("/v1/alerts/operator?windowMinutes=60", apiKey),
        fetchJson("/v1/analytics/zones/trends?zoneId=" + encodeURIComponent(zoneId) + "&hours=24&bucketMinutes=60", apiKey),
        fetchJson("/v1/alerts/timeline?windowMinutes=180&bucketMinutes=15", apiKey),
        exportReport(apiKey, reportFormat)
      ]);

      text("anchored", settlement.anchored);
      text("pending", settlement.pending);
      text("failed", settlement.failed);
      text("quarantined", settlement.quarantined || 0);
      text("trendCount", (trend.points || []).length);
      text("reportPath", reportExport.path || "-");
      text("updated", "Updated " + new Date().toLocaleString());

      const zonesRows = (zones.zones || []).slice(0, 12).map((z) => {
        const riskClass = z.riskBand === "severe" || z.riskBand === "high" ? "critical" : (z.riskBand === "moderate" ? "warning" : "ok");
        return row([z.zoneId, z.averages.pm25, z.averages.no2, z.hotspotIndex, "<span class=\"pill " + riskClass + "\">" + z.riskBand + "</span>"]);
      }).join("");
      document.getElementById("zonesBody").innerHTML = zonesRows || row(["-","-","-","-","-"]);

      const alertRows = (alerts.alerts || []).slice(0, 20).map((a) => {
        return row(["<span class=\"pill " + a.severity + "\">" + a.severity + "</span>", a.code, a.deviceId, a.zoneId]);
      }).join("");
      document.getElementById("alertsBody").innerHTML = alertRows || row(["-","-","-","-"]);

      drawPolyline("trendChart", (trend.points || []).map((p) => ({ value: p.hotspotIndex })), "#1f4bb7");
      drawDualPolyline(
        "alertChart",
        (alertTimeline.points || []).map((p) => ({ value: p.lowQualityCount })),
        "#b7791f",
        (alertTimeline.points || []).map((p) => ({ value: p.highPm25Count })),
        "#c53030"
      );
    }

    document.getElementById("refresh").addEventListener("click", () => {
      load().catch((e) => alert(e.message));
    });
  </script>
</body>
</html>`;

export const adminRoutes: FastifyPluginAsync = async (app) => {
  app.get("/admin", async (_request, reply) => {
    return reply.type("text/html").send(page);
  });
};
