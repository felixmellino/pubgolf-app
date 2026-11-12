import type { Metadata } from "next";
import { ScorecardView } from "@/components/views/scorecard";

export const metadata: Metadata = { title: "Scorecard" };

export default function ScorecardPage() {
  return <ScorecardView />;
}
