export type WorkflowStageId =
  | "nasa_data"
  | "mcp_retrieval"
  | "telemetry_auditor"
  | "risk_analyst"
  | "ai_briefing";

export type StageStatus = "pending" | "processing" | "completed" | "failed";

export interface StageProgressEvent {
  type: "stage";
  stage: WorkflowStageId;
  status: StageStatus;
  detail: string;
  durationMs?: number;
  timestamp: string;
}

export interface BriefingSections {
  executiveSummary: string;
  satelliteObservations: string;
  significantFindings: string;
  dataQualityAndLimitations: string;
  scientificInterpretation: string;
  recommendations: string;
  dataProvenance: string;
}

export interface VerificationCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface NasaCmrAvailability {
  status: "LIVE" | "NO_MATCHES" | "UNAVAILABLE";
  dataset: string;
  collectionId: string | null;
  startDate: string;
  endDate: string;
  totalHits: number | null;
  granuleCount: number | null;
  granuleIds: string[];
  error: string | null;
}

export interface AiBriefingResult {
  ok: true;
  runId: string;
  workflowId: string;
  mode: "live-model" | "deterministic-dry-run";
  provider: string;
  model: string;
  mcpTransport: string;
  registeredAgents: string[];
  mcpToolsAccessed: string[];
  generatedAt: string;
  datasetGeneratedAt: string;
  auditedRecordCount: number;
  thinningRateStatus: string;
  thinningRateReason: string | null;
  datasetBoundary: {
    sourceFile: string;
    regionId: string;
    regionName: string;
    boundingBox: string;
    crs: string;
    processor: string;
  };
  nasaCmrAvailability: NasaCmrAvailability;
  sections: BriefingSections;
  briefing: string;
  auditorNotes: string;
  analystDraft: string;
  verificationChecks: VerificationCheck[];
  records: Array<Record<string, unknown>>;
  stageDurationsMs: {
    mcpRetrievalMs: number;
    telemetryAuditorMs: number;
    cryosphereRiskAnalystMs: number;
    totalMs: number;
  };
}

export interface AiBriefingStatusResponse {
  liveAiConfigured: boolean;
  defaultMode: "live" | "dry-run";
  provider: string;
  model: string;
  workflowId: string;
  mcpTransport: string;
  registeredAgents: Array<{
    id: string;
    name: string;
    role: string;
    responsibilities: string[];
  }>;
  mcpTools: Array<{
    name: string;
    title: string;
    purpose: string;
  }>;
  datasetStatus: {
    available: boolean;
    sourceFile: string;
    generatedAt: string | null;
    regionName: string | null;
    boundingBox: string | null;
    crs: string | null;
    landsatEpochs: number;
    icesat2Tracks: number;
    repeatTrackChanges: number;
    thinningRateStatus: string | null;
    thinningRateReason: string | null;
    error?: string;
  };
  rateLimit: {
    liveMaxPerWindow: number;
    dryRunMaxPerWindow: number;
    windowMinutes: number;
    cooldownSeconds: number;
  };
  authRequired: boolean;
}

export interface StreamErrorEvent {
  type: "error";
  code: string;
  error: string;
  retryable: boolean;
  stage?: WorkflowStageId;
  timestamp: string;
}

export interface StreamResultEvent {
  type: "result";
  data: AiBriefingResult;
  timestamp: string;
}

export type BriefingStreamEvent =
  | StageProgressEvent
  | StreamResultEvent
  | StreamErrorEvent;
