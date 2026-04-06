export type RuntimeStatus = {
  databaseReady: boolean;
  mqttConsumerActive: boolean;
  chainAnchorWorkerActive: boolean;
  quarantineReminderWorkerActive: boolean;
  scheduledReportExporterActive: boolean;
  shuttingDown: boolean;
};

const runtimeStatus: RuntimeStatus = {
  databaseReady: false,
  mqttConsumerActive: false,
  chainAnchorWorkerActive: false,
  quarantineReminderWorkerActive: false,
  scheduledReportExporterActive: false,
  shuttingDown: false
};

export function setRuntimeStatus(patch: Partial<RuntimeStatus>): RuntimeStatus {
  Object.assign(runtimeStatus, patch);
  return getRuntimeStatus();
}

export function getRuntimeStatus(): RuntimeStatus {
  return { ...runtimeStatus };
}
