import { createWriteStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import PDFDocument from "pdfkit";
import type { FastifyBaseLogger } from "fastify";
import { config } from "../config.js";
import { getReportSnapshot, type ReportSnapshot } from "../store.js";

export type ReportFormat = "json" | "csv" | "pdf";

function normalizeReportFormat(input?: string): ReportFormat {
  if (input === "csv" || input === "pdf") return input;
  return "json";
}

function buildReportFileName(ts: Date, format: ReportFormat): string {
  const safe = ts.toISOString().replace(/[:]/g, "-");
  return `report-${safe}.${format}`;
}

function csvCell(value: string | number): string {
  const raw = String(value);
  if (raw.includes(",") || raw.includes("\n") || raw.includes("\"")) {
    return `"${raw.replace(/\"/g, '""')}"`;
  }
  return raw;
}

function toCsv(snapshot: ReportSnapshot): string {
  const lines: string[] = [];
  lines.push("section,key,value");
  lines.push(`meta,generatedAt,${csvCell(snapshot.generatedAt)}`);
  lines.push(`settlement,anchored,${snapshot.settlement.anchored}`);
  lines.push(`settlement,pending,${snapshot.settlement.pending}`);
  lines.push(`settlement,failed,${snapshot.settlement.failed}`);
  lines.push(`settlement,quarantined,${snapshot.settlement.quarantined}`);
  lines.push(`alerts,critical,${snapshot.alerts.critical}`);
  lines.push(`alerts,warning,${snapshot.alerts.warning}`);
  lines.push("");
  lines.push("zones,zoneId,samples,avgPm25,avgNo2,avgQuality,hotspotIndex");

  for (const zone of snapshot.zones) {
    lines.push([
      "zones",
      csvCell(zone.zoneId),
      zone.samples,
      zone.avgPm25,
      zone.avgNo2,
      zone.avgQuality,
      zone.hotspotIndex
    ].join(","));
  }

  return `${lines.join("\n")}\n`;
}

async function writePdfReport(filePath: string, snapshot: ReportSnapshot): Promise<void> {
  await new Promise<void>((resolvePromise, rejectPromise) => {
    const doc = new PDFDocument({ margin: 40 });
    const stream = createWriteStream(filePath);
    doc.pipe(stream);

    doc.fontSize(18).text("AeroGrid Operations Report");
    doc.moveDown(0.5);
    doc.fontSize(10).text(`Generated: ${snapshot.generatedAt}`);
    doc.moveDown();

    doc.fontSize(13).text("Settlement");
    doc.fontSize(10).text(`Anchored: ${snapshot.settlement.anchored}`);
    doc.text(`Pending: ${snapshot.settlement.pending}`);
    doc.text(`Failed: ${snapshot.settlement.failed}`);
    doc.text(`Quarantined: ${snapshot.settlement.quarantined}`);
    doc.moveDown();

    doc.fontSize(13).text("Alerts");
    doc.fontSize(10).text(`Critical: ${snapshot.alerts.critical}`);
    doc.text(`Warning: ${snapshot.alerts.warning}`);
    doc.moveDown();

    doc.fontSize(13).text("Top Zones");
    for (const zone of snapshot.zones.slice(0, 12)) {
      doc.fontSize(10).text(
        `${zone.zoneId} | samples=${zone.samples} | pm25=${zone.avgPm25} | no2=${zone.avgNo2} | quality=${zone.avgQuality} | hotspot=${zone.hotspotIndex}`
      );
    }

    doc.end();
    stream.on("finish", () => resolvePromise());
    stream.on("error", (error) => rejectPromise(error));
  });
}

export async function exportReportNow(formatInput?: string): Promise<{ path: string; snapshot: ReportSnapshot; format: ReportFormat }> {
  const format = normalizeReportFormat(formatInput);
  const outDir = resolve(process.cwd(), config.reportExportDir);
  await mkdir(outDir, { recursive: true });

  const snapshot = await getReportSnapshot({
    analyticsWindowMinutes: 60,
    alertWindowMinutes: 60,
    maxZones: 20
  });

  const reportDate = new Date(snapshot.generatedAt);
  const filePath = resolve(outDir, buildReportFileName(reportDate, format));

  if (format === "csv") {
    await writeFile(filePath, toCsv(snapshot), "utf-8");
  } else if (format === "pdf") {
    await writePdfReport(filePath, snapshot);
  } else {
    await writeFile(filePath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf-8");
  }

  return { path: filePath, snapshot, format };
}

export function startScheduledReportExporter(logger: FastifyBaseLogger): NodeJS.Timeout | null {
  if (!config.reportExportEnabled) {
    logger.info("Report exporter disabled");
    return null;
  }

  const tick = async () => {
    try {
      const result = await exportReportNow(config.reportExportFormat);
      logger.info({ path: result.path, format: result.format, zones: result.snapshot.zones.length }, "Report exported");
    } catch (error) {
      logger.error({ error }, "Report export failed");
    }
  };

  void tick();
  return setInterval(() => {
    void tick();
  }, config.reportExportIntervalMs);
}
