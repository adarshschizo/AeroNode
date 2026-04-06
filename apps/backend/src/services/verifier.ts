import { createHmac, timingSafeEqual } from "node:crypto";
import type { DeviceRecord, TelemetryInput } from "../models.js";

export function buildSignaturePayload(input: TelemetryInput): string {
  const values = [
    input.deviceId,
    input.ts,
    input.pm25,
    input.pm10,
    input.no2,
    input.o3,
    input.co,
    input.so2,
    input.voc,
    input.temperature,
    input.humidity,
    input.airflowM3h ?? "",
    input.powerKw ?? ""
  ];
  return values.join("|");
}

export function verifyTelemetrySignature(input: TelemetryInput, device: DeviceRecord): boolean {
  const payload = buildSignaturePayload(input);
  const expected = createHmac("sha256", device.secret).update(payload).digest("hex");
  const expectedBuffer = Buffer.from(expected, "utf-8");
  const receivedBuffer = Buffer.from(input.signature, "utf-8");

  if (expectedBuffer.length !== receivedBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, receivedBuffer);
}
