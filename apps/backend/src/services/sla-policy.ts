import type { ZoneOperationalSnapshot } from "../store.js";

export type SlaTier = "bronze" | "silver" | "gold";

export type SlaPolicy = {
  tier: SlaTier;
  uptimeMin: number;
  dataCompletenessMin: number;
  calibrationComplianceMin: number;
  responseMinutes: number;
};

export type ZoneSlaAssessment = ZoneOperationalSnapshot & {
  policies: {
    bronze: boolean;
    silver: boolean;
    gold: boolean;
  };
  recommendedTier: SlaTier | "non-compliant";
  breachSeverity: 0 | 1 | 2 | 3;
  breachReasons: string[];
};

export const slaPolicies: SlaPolicy[] = [
  {
    tier: "bronze",
    uptimeMin: 0.99,
    dataCompletenessMin: 0.9,
    calibrationComplianceMin: 0.97,
    responseMinutes: 60
  },
  {
    tier: "silver",
    uptimeMin: 0.995,
    dataCompletenessMin: 0.95,
    calibrationComplianceMin: 0.99,
    responseMinutes: 30
  },
  {
    tier: "gold",
    uptimeMin: 0.999,
    dataCompletenessMin: 0.97,
    calibrationComplianceMin: 0.995,
    responseMinutes: 15
  }
];

function meetsPolicy(snapshot: ZoneOperationalSnapshot, policy: SlaPolicy): boolean {
  return snapshot.uptimePercent >= policy.uptimeMin
    && snapshot.dataCompletenessPercent >= policy.dataCompletenessMin
    && snapshot.calibrationCompliancePercent >= policy.calibrationComplianceMin;
}

function classifySeverity(snapshot: ZoneOperationalSnapshot): 0 | 1 | 2 | 3 {
  if (snapshot.uptimePercent < 0.95 || snapshot.dataCompletenessPercent < 0.9 || snapshot.riskBand === "severe") {
    return 1;
  }

  if (snapshot.uptimePercent < 0.99 || snapshot.dataCompletenessPercent < 0.95 || snapshot.calibrationCompliancePercent < 0.99) {
    return 2;
  }

  if (snapshot.uptimePercent < 0.999 || snapshot.calibrationCompliancePercent < 0.995) {
    return 3;
  }

  return 0;
}

export function assessZoneSla(snapshot: ZoneOperationalSnapshot): ZoneSlaAssessment {
  const bronze = meetsPolicy(snapshot, slaPolicies[0]);
  const silver = meetsPolicy(snapshot, slaPolicies[1]);
  const gold = meetsPolicy(snapshot, slaPolicies[2]);
  const breachReasons: string[] = [];

  if (!bronze) {
    breachReasons.push("Below bronze service targets");
  }
  if (snapshot.uptimePercent < slaPolicies[1].uptimeMin) {
    breachReasons.push("Uptime below silver threshold");
  }
  if (snapshot.dataCompletenessPercent < slaPolicies[1].dataCompletenessMin) {
    breachReasons.push("Data completeness below silver threshold");
  }
  if (snapshot.calibrationCompliancePercent < slaPolicies[1].calibrationComplianceMin) {
    breachReasons.push("Calibration compliance below silver threshold");
  }
  if (snapshot.riskBand === "high" || snapshot.riskBand === "severe") {
    breachReasons.push(`Operational risk band ${snapshot.riskBand}`);
  }

  let recommendedTier: SlaTier | "non-compliant" = "non-compliant";
  if (gold) {
    recommendedTier = "gold";
  } else if (silver) {
    recommendedTier = "silver";
  } else if (bronze) {
    recommendedTier = "bronze";
  }

  return {
    ...snapshot,
    policies: { bronze, silver, gold },
    recommendedTier,
    breachSeverity: classifySeverity(snapshot),
    breachReasons: bronze ? breachReasons.filter((reason) => !reason.startsWith("Below bronze")) : breachReasons
  };
}

export function summarizeSlaAssessments(assessments: ZoneSlaAssessment[]): {
  totalZones: number;
  compliantZones: number;
  breachedZones: number;
  severity1: number;
  severity2: number;
  severity3: number;
} {
  return assessments.reduce(
    (summary, assessment) => {
      if (assessment.recommendedTier !== "non-compliant") {
        summary.compliantZones += 1;
      } else {
        summary.breachedZones += 1;
      }

      if (assessment.breachSeverity === 1) summary.severity1 += 1;
      if (assessment.breachSeverity === 2) summary.severity2 += 1;
      if (assessment.breachSeverity === 3) summary.severity3 += 1;
      summary.totalZones += 1;
      return summary;
    },
    {
      totalZones: 0,
      compliantZones: 0,
      breachedZones: 0,
      severity1: 0,
      severity2: 0,
      severity3: 0
    }
  );
}
