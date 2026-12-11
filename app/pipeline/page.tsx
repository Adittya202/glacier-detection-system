import type { Metadata } from "next";
import { PipelineJobsWorkspace } from "@/components/operations/OperationsWorkspace";

export const metadata: Metadata = {
  title: "Pipeline Jobs | GMEWS",
  description: "6-month automated NASA Earthdata ingestion and risk evaluation pipeline status.",
};

export default function PipelinePage() {
  return <PipelineJobsWorkspace />;
}
