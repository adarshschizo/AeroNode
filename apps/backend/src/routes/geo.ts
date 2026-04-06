import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { listZoneOperationalSnapshots } from "../store.js";

const zoneMapQuerySchema = z.object({
  windowMinutes: z.coerce.number().int().min(5).max(1440).optional(),
  west: z.coerce.number().min(-180).max(180).optional(),
  south: z.coerce.number().min(-90).max(90).optional(),
  east: z.coerce.number().min(-180).max(180).optional(),
  north: z.coerce.number().min(-90).max(90).optional()
});

const tileParamsSchema = z.object({
  z: z.coerce.number().int().min(0).max(22),
  x: z.coerce.number().int().min(0),
  y: z.coerce.number().int().min(0)
});

function tileBounds(z: number, x: number, y: number) {
  const n = 2 ** z;
  const west = (x / n) * 360 - 180;
  const east = ((x + 1) / n) * 360 - 180;
  const northRad = Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n)));
  const southRad = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 1) / n)));
  const north = (northRad * 180) / Math.PI;
  const south = (southRad * 180) / Math.PI;
  return { west, south, east, north };
}

function isInsideBounds(lat: number, lon: number, bounds: { west: number; south: number; east: number; north: number }) {
  return lon >= bounds.west && lon <= bounds.east && lat >= bounds.south && lat <= bounds.north;
}

export const geoRoutes: FastifyPluginAsync = async (app) => {
  app.get("/v1/maps/zones", async (request) => {
    const query = zoneMapQuerySchema.parse(request.query ?? {});
    const windowMinutes = query.windowMinutes ?? 60;
    const snapshots = await listZoneOperationalSnapshots(windowMinutes);
    const bounds = query.west !== undefined && query.south !== undefined && query.east !== undefined && query.north !== undefined
      ? { west: query.west, south: query.south, east: query.east, north: query.north }
      : null;

    const features = snapshots
      .filter((snapshot) => !bounds || isInsideBounds(snapshot.centroid.lat, snapshot.centroid.lon, bounds))
      .map((snapshot) => ({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [snapshot.centroid.lon, snapshot.centroid.lat]
        },
        properties: {
          zoneId: snapshot.zoneId,
          deviceCount: snapshot.deviceCount,
          activeDeviceCount: snapshot.activeDeviceCount,
          calibratedDeviceCount: snapshot.calibratedDeviceCount,
          activeFiltrationNodes: snapshot.activeFiltrationNodes,
          samples: snapshot.samples,
          averages: snapshot.averages,
          hotspotIndex: snapshot.hotspotIndex,
          riskBand: snapshot.riskBand,
          uptimePercent: snapshot.uptimePercent,
          dataCompletenessPercent: snapshot.dataCompletenessPercent,
          calibrationCompliancePercent: snapshot.calibrationCompliancePercent
        }
      }));

    return {
      type: "FeatureCollection",
      windowMinutes,
      bounds,
      featureCount: features.length,
      features
    };
  });

  app.get("/v1/maps/zones/tiles/:z/:x/:y", async (request) => {
    const params = tileParamsSchema.parse(request.params);
    const windowMinutes = zoneMapQuerySchema.parse(request.query ?? {}).windowMinutes ?? 60;
    const bounds = tileBounds(params.z, params.x, params.y);
    const snapshots = await listZoneOperationalSnapshots(windowMinutes);

    const features = snapshots
      .filter((snapshot) => isInsideBounds(snapshot.centroid.lat, snapshot.centroid.lon, bounds))
      .map((snapshot) => ({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [snapshot.centroid.lon, snapshot.centroid.lat]
        },
        properties: {
          zoneId: snapshot.zoneId,
          deviceCount: snapshot.deviceCount,
          activeDeviceCount: snapshot.activeDeviceCount,
          activeFiltrationNodes: snapshot.activeFiltrationNodes,
          hotspotIndex: snapshot.hotspotIndex,
          riskBand: snapshot.riskBand,
          uptimePercent: snapshot.uptimePercent,
          dataCompletenessPercent: snapshot.dataCompletenessPercent,
          calibrationCompliancePercent: snapshot.calibrationCompliancePercent
        }
      }));

    return {
      type: "FeatureCollection",
      tile: params,
      bounds,
      windowMinutes,
      featureCount: features.length,
      features
    };
  });
};
