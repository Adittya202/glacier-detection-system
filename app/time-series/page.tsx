import type { Metadata } from "next";
import TimeSeriesWorkspace from "@/components/timeseries/TimeSeriesWorkspace";

export const metadata: Metadata = {
  title: "Time Series & 6-Month Comparison | GMEWS",
  description:
    "2017–2024 Siachen Glacier Mass Balance, 6-month January vs. July comparison, glacier facies distribution, and live NASA Earthdata CMR subsetting.",
};

export default function TimeSeriesPage() {
  return <TimeSeriesWorkspace />;
}
