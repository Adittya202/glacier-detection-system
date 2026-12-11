import type { Metadata } from "next";
import { DataSourcesWorkspace } from "@/components/operations/OperationsWorkspace";

export const metadata: Metadata = {
  title: "NASA Data Sources | GMEWS",
  description: "Landsat 8, Landsat 9, ICESat-2, and MODIS satellite sources and GMEWS APIs.",
};

export default function DataSourcesPage() {
  return <DataSourcesWorkspace />;
}
