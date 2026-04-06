import { z } from "zod";

export const deviceTypeSchema = z.enum(["sensor", "filtration", "gateway"]);

export const registerDeviceSchema = z.object({
  deviceId: z.string().min(3),
  type: deviceTypeSchema,
  zoneId: z.string().min(2),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  calibrationDate: z.string().datetime(),
  firmwareVersion: z.string().min(1),
  secret: z.string().min(8).optional()
});

export const telemetrySchema = z.object({
  deviceId: z.string().min(3),
  ts: z.string().datetime(),
  pm25: z.number().nonnegative(),
  pm10: z.number().nonnegative(),
  no2: z.number().nonnegative(),
  o3: z.number().nonnegative(),
  co: z.number().nonnegative(),
  so2: z.number().nonnegative(),
  voc: z.number().nonnegative(),
  temperature: z.number(),
  humidity: z.number().min(0).max(100),
  airflowM3h: z.number().nonnegative().optional(),
  powerKw: z.number().nonnegative().optional(),
  signature: z.string().min(16)
});

export type RegisterDeviceInput = z.infer<typeof registerDeviceSchema>;
export type TelemetryInput = z.infer<typeof telemetrySchema>;

export type DeviceRecord = {
  deviceId: string;
  type: z.infer<typeof deviceTypeSchema>;
  zoneId: string;
  lat: number;
  lon: number;
  calibrationDate: string;
  firmwareVersion: string;
  secret: string;
  registeredAt: string;
};

export type TelemetryRecord = Omit<TelemetryInput, "signature"> & {
  ingestTs: string;
  qualityScore: number;
};
