import { useMemo, useState } from "react";
import { exportReport, loadDashboardData, type AlertTimelinePoint, type MapFeature, type RiskBand, type SlaAssessment, type ZoneAnalytics } from "./api";

type Persona = "city" | "industrial" | "operator";

type DashboardState = {
  settlement: {
    anchored: number;
    pending: number;
    failed: number;
    quarantined: number;
  };
  zoneAnalytics: {
    zoneCount: number;
    zones: ZoneAnalytics[];
  };
  alerts: {
    total: number;
    critical: number;
    warning: number;
    alerts: Array<{
      severity: "warning" | "critical";
      code: string;
      zoneId: string;
      deviceId: string;
      timestamp: string;
    }>;
  };
  alertTimeline: {
    points: AlertTimelinePoint[];
  };
  mapZones: {
    featureCount: number;
    features: MapFeature[];
  };
  slaAssessments: {
    summary: {
      breached: number;
    };
    assessments: SlaAssessment[];
  };
  policies: {
    policies: Array<{
      tier: string;
      targetUptimePercent: number;
      targetCalibrationCompliancePercent: number;
      maxHotspotIndex: number;
    }>;
  };
  trend: {
    points: Array<{
      bucketStart: string;
      hotspotIndex: number;
    }>;
  };
};

const PERSONA_COPY: Record<Persona, { title: string; focus: string; blurb: string }> = {
  city: {
    title: "City Command",
    focus: "Population exposure and hotspot mitigation",
    blurb: "Track high-risk zones, health-impact indicators, and SLA breaches that affect public services."
  },
  industrial: {
    title: "Industrial Operations",
    focus: "Incident readiness and emission stability",
    blurb: "Monitor filtration performance and anomaly bursts around heavy-emission corridors."
  },
  operator: {
    title: "Operator Fleet",
    focus: "Device reliability and calibration hygiene",
    blurb: "Keep quarantine queues short, keep calibration fresh, and resolve warning patterns before escalation."
  }
};

function riskClass(riskBand: RiskBand): string {
  if (riskBand === "severe") return "risk-severe";
  if (riskBand === "high") return "risk-high";
  if (riskBand === "moderate") return "risk-moderate";
  return "risk-low";
}

function TinyTrend({ points }: { points: Array<{ hotspotIndex: number }> }) {
  if (points.length === 0) {
    return <div className="chart-empty">No trend points yet</div>;
  }

  const width = 620;
  const height = 180;
  const pad = 14;
  const values = points.map((p) => p.hotspotIndex);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);

  const poly = points
    .map((point, index) => {
      const x = pad + (index / Math.max(1, points.length - 1)) * (width - pad * 2);
      const y = height - pad - ((point.hotspotIndex - min) / span) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Zone hotspot trend">
      <polyline points={poly} className="chart-line" />
    </svg>
  );
}

function DualTimeline({ points }: { points: AlertTimelinePoint[] }) {
  if (points.length === 0) {
    return <div className="chart-empty">No alert timeline points yet</div>;
  }

  const width = 620;
  const height = 180;
  const pad = 14;
  const values = points.flatMap((point) => [point.lowQualityCount, point.highPm25Count]);
  const max = Math.max(1, ...values);

  function buildLine(selector: "lowQualityCount" | "highPm25Count") {
    return points
      .map((point, index) => {
        const x = pad + (index / Math.max(1, points.length - 1)) * (width - pad * 2);
        const y = height - pad - ((point[selector] ?? 0) / max) * (height - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Alert timeline">
      <polyline points={buildLine("lowQualityCount")} className="chart-line-warning" />
      <polyline points={buildLine("highPm25Count")} className="chart-line-critical" />
    </svg>
  );
}

function GeoScatter({ features }: { features: MapFeature[] }) {
  const width = 620;
  const height = 280;
  const points = features.slice(0, 120).map((feature) => {
    const [lon, lat] = feature.geometry.coordinates;
    const x = ((lon + 180) / 360) * width;
    const y = ((90 - lat) / 180) * height;
    return {
      x,
      y,
      zoneId: feature.properties.zoneId,
      riskBand: feature.properties.riskBand
    };
  });

  return (
    <svg className="geo" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Zone map scatter">
      {points.map((point) => (
        <circle
          key={`${point.zoneId}-${point.x.toFixed(2)}-${point.y.toFixed(2)}`}
          cx={point.x}
          cy={point.y}
          r={5}
          className={`geo-dot ${riskClass(point.riskBand)}`}
        >
          <title>{point.zoneId}</title>
        </circle>
      ))}
    </svg>
  );
}

export function App() {
  const [persona, setPersona] = useState<Persona>("city");
  const [apiKey, setApiKey] = useState("");
  const [jwtToken, setJwtToken] = useState("");
  const [zoneId, setZoneId] = useState("industrial-west-2");
  const [windowMinutes, setWindowMinutes] = useState(60);
  const [slaWindowMinutes, setSlaWindowMinutes] = useState(1440);
  const [reportFormat, setReportFormat] = useState<"json" | "csv" | "pdf">("json");
  const [reportPath, setReportPath] = useState("-");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState("Not loaded");
  const [dashboard, setDashboard] = useState<DashboardState | null>(null);

  const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || "";

  const personaContent = useMemo(() => PERSONA_COPY[persona], [persona]);

  async function refresh() {
    if (!apiKey.trim()) {
      setError("Enter your x-api-key before loading dashboard data.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const payload = await loadDashboardData(
        {
          apiBaseUrl,
          apiKey,
          jwtToken: jwtToken.trim() || undefined
        },
        windowMinutes,
        slaWindowMinutes,
        zoneId
      );
      setDashboard(payload);
      setLastUpdated(new Date().toLocaleString());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unexpected dashboard load failure");
    } finally {
      setLoading(false);
    }
  }

  async function handleExport() {
    if (!apiKey.trim()) {
      setError("Enter your x-api-key before exporting reports.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const output = await exportReport(
        {
          apiBaseUrl,
          apiKey,
          jwtToken: jwtToken.trim() || undefined
        },
        reportFormat
      );
      setReportPath(output.path || "-");
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Report export failed");
    } finally {
      setLoading(false);
    }
  }

  const topZones = dashboard?.zoneAnalytics.zones.slice(0, 8) ?? [];
  const latestAlerts = dashboard?.alerts.alerts.slice(0, 8) ?? [];
  const topAssessments = dashboard?.slaAssessments.assessments.slice(0, 8) ?? [];

  return (
    <main className="shell">
      <div className="bg-orb bg-orb-left" />
      <div className="bg-orb bg-orb-right" />

      <section className="hero">
        <h1>AeroGrid Pulseboard</h1>
        <p>{personaContent.blurb}</p>
        <div className="persona-strip">
          {(Object.keys(PERSONA_COPY) as Persona[]).map((item) => (
            <button
              key={item}
              className={`persona-btn ${item === persona ? "active" : ""}`}
              onClick={() => setPersona(item)}
              type="button"
            >
              <span>{PERSONA_COPY[item].title}</span>
              <small>{PERSONA_COPY[item].focus}</small>
            </button>
          ))}
        </div>
        <div className="hero-meta">
          <span>Last update: {lastUpdated}</span>
          <span>Report path: {reportPath}</span>
          {apiBaseUrl ? <span>API base: {apiBaseUrl}</span> : <span>API base: same origin or Vite proxy</span>}
        </div>
      </section>

      <section className="controls panel">
        <label>
          API key
          <input type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="x-api-key" />
        </label>
        <label>
          JWT token (optional)
          <input type="password" value={jwtToken} onChange={(event) => setJwtToken(event.target.value)} placeholder="Bearer token value" />
        </label>
        <label>
          Focus zone
          <input type="text" value={zoneId} onChange={(event) => setZoneId(event.target.value)} placeholder="industrial-west-2" />
        </label>
        <label>
          Window minutes
          <input type="number" min={5} max={1440} value={windowMinutes} onChange={(event) => setWindowMinutes(Number(event.target.value) || 60)} />
        </label>
        <label>
          SLA window
          <input
            type="number"
            min={60}
            max={10080}
            value={slaWindowMinutes}
            onChange={(event) => setSlaWindowMinutes(Number(event.target.value) || 1440)}
          />
        </label>
        <label>
          Report format
          <select value={reportFormat} onChange={(event) => setReportFormat(event.target.value as "json" | "csv" | "pdf")}>
            <option value="json">json</option>
            <option value="csv">csv</option>
            <option value="pdf">pdf</option>
          </select>
        </label>
        <button onClick={refresh} type="button" disabled={loading}>
          {loading ? "Loading..." : "Refresh dashboard"}
        </button>
        <button onClick={handleExport} type="button" disabled={loading} className="secondary">
          Export report
        </button>
      </section>

      {error ? <section className="error">{error}</section> : null}

      <section className="stats">
        <article className="metric panel">
          <h2>Anchored</h2>
          <strong>{dashboard?.settlement.anchored ?? "-"}</strong>
        </article>
        <article className="metric panel">
          <h2>Pending</h2>
          <strong>{dashboard?.settlement.pending ?? "-"}</strong>
        </article>
        <article className="metric panel">
          <h2>Quarantined</h2>
          <strong>{dashboard?.settlement.quarantined ?? "-"}</strong>
        </article>
        <article className="metric panel">
          <h2>Zone count</h2>
          <strong>{dashboard?.zoneAnalytics.zoneCount ?? "-"}</strong>
        </article>
        <article className="metric panel">
          <h2>SLA breaches</h2>
          <strong>{dashboard?.slaAssessments.summary.breached ?? "-"}</strong>
        </article>
        <article className="metric panel">
          <h2>Alerts</h2>
          <strong>{dashboard?.alerts.total ?? "-"}</strong>
        </article>
      </section>

      <section className="layout-two">
        <article className="panel">
          <header>
            <h3>Geo Hotspots</h3>
            <p>{dashboard?.mapZones.featureCount ?? 0} features rendered</p>
          </header>
          <GeoScatter features={dashboard?.mapZones.features ?? []} />
        </article>

        <article className="panel">
          <header>
            <h3>SLA Policies</h3>
            <p>Current policy envelope for operational guarantees</p>
          </header>
          <ul className="policy-list">
            {(dashboard?.policies.policies ?? []).map((policy) => (
              <li key={policy.tier}>
                <strong>{policy.tier}</strong>
                <span>Uptime {policy.targetUptimePercent}%</span>
                <span>Calibration {policy.targetCalibrationCompliancePercent}%</span>
                <span>Hotspot max {policy.maxHotspotIndex}</span>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="layout-two">
        <article className="panel">
          <header>
            <h3>Zone Risk Table</h3>
            <p>Top zones by hotspot index and risk signal</p>
          </header>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Zone</th>
                  <th>PM2.5</th>
                  <th>NO2</th>
                  <th>Uptime</th>
                  <th>Calibration</th>
                  <th>Risk</th>
                </tr>
              </thead>
              <tbody>
                {topZones.map((zone) => (
                  <tr key={zone.zoneId}>
                    <td>{zone.zoneId}</td>
                    <td>{zone.averages.pm25.toFixed(1)}</td>
                    <td>{zone.averages.no2.toFixed(1)}</td>
                    <td>{zone.uptimePercent.toFixed(1)}%</td>
                    <td>{zone.calibrationCompliancePercent.toFixed(1)}%</td>
                    <td>
                      <span className={`badge ${riskClass(zone.riskBand)}`}>{zone.riskBand}</span>
                    </td>
                  </tr>
                ))}
                {topZones.length === 0 ? (
                  <tr>
                    <td colSpan={6}>No zone analytics yet</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </article>

        <article className="panel">
          <header>
            <h3>SLA Assessments</h3>
            <p>Evaluation results and breach reasons by zone</p>
          </header>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Zone</th>
                  <th>Tier</th>
                  <th>Severity</th>
                  <th>Reasons</th>
                </tr>
              </thead>
              <tbody>
                {topAssessments.map((assessment) => (
                  <tr key={assessment.zoneId}>
                    <td>{assessment.zoneId}</td>
                    <td>{assessment.evaluatedTier}</td>
                    <td>{assessment.breachSeverity}</td>
                    <td>{assessment.breachReasons.length > 0 ? assessment.breachReasons.join("; ") : "none"}</td>
                  </tr>
                ))}
                {topAssessments.length === 0 ? (
                  <tr>
                    <td colSpan={4}>No assessments yet</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <section className="layout-two">
        <article className="panel">
          <header>
            <h3>Zone Trend</h3>
            <p>24 hour hotspot index for {zoneId}</p>
          </header>
          <TinyTrend points={dashboard?.trend.points ?? []} />
        </article>

        <article className="panel">
          <header>
            <h3>Alert Timeline</h3>
            <p>Low quality versus high PM2.5 count by bucket</p>
          </header>
          <DualTimeline points={dashboard?.alertTimeline.points ?? []} />
        </article>
      </section>

      <section className="panel">
        <header>
          <h3>Latest Alerts</h3>
          <p>Most recent warning and critical records</p>
        </header>
        <div className="alert-list">
          {latestAlerts.map((alert) => (
            <article className="alert-card" key={`${alert.deviceId}-${alert.timestamp}-${alert.code}`}>
              <span className={`badge ${alert.severity === "critical" ? "risk-severe" : "risk-high"}`}>{alert.severity}</span>
              <strong>{alert.code}</strong>
              <small>{alert.zoneId}</small>
              <small>{alert.deviceId}</small>
              <small>{new Date(alert.timestamp).toLocaleString()}</small>
            </article>
          ))}
          {latestAlerts.length === 0 ? <div className="chart-empty">No operator alerts yet</div> : null}
        </div>
      </section>
    </main>
  );
}
