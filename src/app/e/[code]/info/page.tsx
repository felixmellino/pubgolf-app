import type { Metadata } from "next";
import { InfoView } from "@/components/views/info";

export const metadata: Metadata = { title: "Info" };

export default function InfoPage() {
  return <InfoView />;
}
