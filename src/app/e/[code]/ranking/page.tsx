import type { Metadata } from "next";
import { RankingView } from "@/components/views/ranking";

export const metadata: Metadata = { title: "Ranking" };

export default function RankingPage() {
  return <RankingView />;
}
