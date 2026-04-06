type HttpMetricKey = string;

type HttpMetric = {
  count: number;
  durationMsSum: number;
};

const httpMetrics = new Map<HttpMetricKey, HttpMetric>();

function metricKey(method: string, path: string, statusClass: string): HttpMetricKey {
  return `${method}|${path}|${statusClass}`;
}

function escapeLabel(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export function recordHttpRequestMetric(input: {
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
}): void {
  const statusClass = `${Math.floor(input.statusCode / 100)}xx`;
  const normalizedPath = input.path || "unknown";
  const key = metricKey(input.method.toUpperCase(), normalizedPath, statusClass);
  const current = httpMetrics.get(key) ?? { count: 0, durationMsSum: 0 };

  current.count += 1;
  current.durationMsSum += Math.max(0, input.durationMs);
  httpMetrics.set(key, current);
}

export function renderPrometheusMetrics(input: {
  appStartTime: number;
  runtime: {
    databaseReady: boolean;
    mqttConsumerActive: boolean;
    chainAnchorWorkerActive: boolean;
    quarantineReminderWorkerActive: boolean;
    scheduledReportExporterActive: boolean;
    shuttingDown: boolean;
  };
}): string {
  const lines: string[] = [];
  lines.push("# HELP aerogrid_http_requests_total Total HTTP requests by method, path and status class.");
  lines.push("# TYPE aerogrid_http_requests_total counter");

  for (const [key, value] of httpMetrics.entries()) {
    const [method, path, statusClass] = key.split("|");
    lines.push(
      `aerogrid_http_requests_total{method=\"${escapeLabel(method)}\",path=\"${escapeLabel(path)}\",status_class=\"${escapeLabel(statusClass)}\"} ${value.count}`
    );
  }

  lines.push("# HELP aerogrid_http_request_duration_ms_sum Total request duration in milliseconds by method, path and status class.");
  lines.push("# TYPE aerogrid_http_request_duration_ms_sum counter");

  for (const [key, value] of httpMetrics.entries()) {
    const [method, path, statusClass] = key.split("|");
    lines.push(
      `aerogrid_http_request_duration_ms_sum{method=\"${escapeLabel(method)}\",path=\"${escapeLabel(path)}\",status_class=\"${escapeLabel(statusClass)}\"} ${value.durationMsSum.toFixed(3)}`
    );
  }

  lines.push("# HELP aerogrid_runtime_component_up Runtime state for major components (1=up, 0=down).");
  lines.push("# TYPE aerogrid_runtime_component_up gauge");

  const componentStates: Record<string, boolean> = {
    database: input.runtime.databaseReady,
    mqtt_consumer: input.runtime.mqttConsumerActive,
    chain_anchor_worker: input.runtime.chainAnchorWorkerActive,
    quarantine_reminder_worker: input.runtime.quarantineReminderWorkerActive,
    scheduled_report_exporter: input.runtime.scheduledReportExporterActive,
    shutting_down: input.runtime.shuttingDown
  };

  for (const [component, up] of Object.entries(componentStates)) {
    lines.push(`aerogrid_runtime_component_up{component=\"${component}\"} ${up ? 1 : 0}`);
  }

  lines.push("# HELP aerogrid_process_uptime_seconds Process uptime in seconds.");
  lines.push("# TYPE aerogrid_process_uptime_seconds gauge");
  lines.push(`aerogrid_process_uptime_seconds ${(Date.now() - input.appStartTime) / 1000}`);

  return `${lines.join("\n")}\n`;
}
