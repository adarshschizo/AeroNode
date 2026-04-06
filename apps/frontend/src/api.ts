export type RiskBand = "low" | "moderate" | "high" | "severe";

export type ZoneAnalytics = {
  zoneId: string;
  averages: {
    pm25: number;
    no2: number;
  };
  hotspotIndex: number;
  riskBand: RiskBand;
  uptimePercent: number;
  calibrationCompliancePercent: number;
};

export type AlertsResponse = {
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

export type AlertTimelinePoint = {
  bucketStart: string;
  lowQualityCount: number;
  highPm25Count: number;
};

export type SlaAssessment = {
  zoneId: string;
  recommendedTier: "bronze" | "silver" | "gold" | "non-compliant";
  evaluatedTier: "bronze" | "silver" | "gold";
  breachSeverity: "none" | "warning" | "critical";
  breachReasons: string[];
};

export type MapFeature = {
  geometry: {
    coordinates: [number, number];
  };
  properties: {
    zoneId: string;
    hotspotIndex: number;
    riskBand: RiskBand;
  };
};

export type ClientOptions = {
  apiBaseUrl?: string;
  apiKey: string;
  jwtToken?: string;
};

function withHeaders(apiKey: string, jwtToken?: string): Record<string, string> {
  const headers: Record<string, string> = { "x-api-key": apiKey };
  if (jwtToken) {
    headers.Authorization = `Bearer ${jwtToken}`;
  }
  return headers;
}

async function getJson<T>(path: string, options: ClientOptions): Promise<T> {
  const apiBaseUrl = options.apiBaseUrl ?? "";
  const response = await fetch(`${apiBaseUrl}${path}`, {
    headers: withHeaders(options.apiKey, options.jwtToken)
  });

  if (!response.ok) {
    throw new Error(`${path} returned ${response.status}`);
  }

  return (await response.json()) as T;
}

async function postJson<T>(path: string, body: unknown, options: ClientOptions): Promise<T> {
  const apiBaseUrl = options.apiBaseUrl ?? "";
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...withHeaders(options.apiKey, options.jwtToken)
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    throw new Error(`${path} returned ${response.status}`);
  }

  return (await response.json()) as T;
}

export async function loadDashboardData(options: ClientOptions, windowMinutes: number, slaWindowMinutes: number, zoneId: string) {
  const [settlement, zoneAnalytics, alerts, alertTimeline, mapZones, slaAssessments, policies, trend] = await Promise.all([
    getJson<{
      anchored: number;
      pending: number;
      failed: number;
      quarantined: number;
    }>("/v1/settlement/status", options),
    getJson<{ zoneCount: number; zones: ZoneAnalytics[] }>(`/v1/analytics/zones?windowMinutes=${windowMinutes}`, options),
    getJson<AlertsResponse>(`/v1/alerts/operator?windowMinutes=${windowMinutes}`, options),
    getJson<{ points: AlertTimelinePoint[] }>("/v1/alerts/timeline?windowMinutes=180&bucketMinutes=15", options),
    getJson<{ featureCount: number; features: MapFeature[] }>(`/v1/maps/zones?windowMinutes=${windowMinutes}`, options),
    getJson<{ summary: { breached: number }; assessments: SlaAssessment[] }>(`/v1/sla/assessments?windowMinutes=${slaWindowMinutes}`, options),
    getJson<{ policies: Array<{ tier: string; targetUptimePercent: number; targetCalibrationCompliancePercent: number; maxHotspotIndex: number }> }>("/v1/sla/policies", options),
    getJson<{ points: Array<{ bucketStart: string; hotspotIndex: number }> }>(
      `/v1/analytics/zones/trends?zoneId=${encodeURIComponent(zoneId)}&hours=24&bucketMinutes=60`,
      options
    )
  ]);

  return {
    settlement,
    zoneAnalytics,
    alerts,
    alertTimeline,
    mapZones,
    slaAssessments,
    policies,
    trend
  };
}

export async function exportReport(options: ClientOptions, format: "json" | "csv" | "pdf") {
  return postJson<{ path: string }>("/v1/reports/export", { format }, options);
}
