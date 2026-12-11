import type { Metadata } from "next";
import { BriefingsWorkspace } from "@/components/operations/OperationsWorkspace";

export const metadata: Metadata = {
  title: "Executive Risk Briefings | GMEWS",
  description: "Downloadable and printable cryosphere risk summaries for disaster preparedness.",
};

export default function BriefingsPage() {
  return <BriefingsWorkspace />;
}
