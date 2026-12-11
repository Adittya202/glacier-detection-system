import type { Metadata } from "next";
import RiskAssessmentWorkspace from "@/components/alerts/RiskAssessmentWorkspace";

export const metadata: Metadata = {
  title: "Automated Risk Assessment & Expert Verification | GMEWS",
  description:
    "4-tier glacier risk framework (Normal, Watch, Warning, Critical), automated threshold evaluator, and human-in-the-loop expert verification panel.",
};

export default function AlertsPage() {
  return <RiskAssessmentWorkspace />;
}
