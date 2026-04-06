import { config } from "../config.js";
import type { DeviceRecord, TelemetryRecord } from "../models.js";

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function daysBetween(a: Date, b: Date): number {
  const ms = Math.abs(a.getTime() - b.getTime());
  return ms / (1000 * 60 * 60 * 24);
}

export function computeCalibrationScore(device: DeviceRecord): number {
  const now = new Date();
  const calibratedAt = new Date(device.calibrationDate);
  const ageDays = daysBetween(now, calibratedAt);
  const freshness = 1 - ageDays / config.maxCalibrationAgeDays;
  return clamp(freshness, 0, 1);
}

export function computeTelemetryQuality(telemetry: Omit<TelemetryRecord, "ingestTs" | "qualityScore">): number {
  let score = 1;

  if (telemetry.pm25 > 1200 || telemetry.pm10 > 1500) score -= 0.25;
  if (telemetry.no2 > 500 || telemetry.so2 > 500 || telemetry.co > 80) score -= 0.20;
  if (telemetry.humidity < 2 || telemetry.humidity > 98) score -= 0.10;
  if (telemetry.temperature < -35 || telemetry.temperature > 65) score -= 0.10;

  return clamp(score, 0, 1);
}

export function computeEpochWeight(params: {
  uptimeScore: number;
  qualityScore: number;
  calibrationScore: number;
  impactScore: number;
}): number {
  const { uptimeScore, qualityScore, calibrationScore, impactScore } = params;
  const boundedImpact = Math.min(impactScore, 1);
  return (
    0.35 * clamp(uptimeScore, 0, 1) +
    0.3 * clamp(qualityScore, 0, 1) +
    0.2 * clamp(calibrationScore, 0, 1) +
    0.15 * clamp(boundedImpact, 0, 1)
  );
}
