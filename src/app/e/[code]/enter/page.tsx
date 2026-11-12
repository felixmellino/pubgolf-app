import type { Metadata } from "next";
import { EnterView } from "@/components/views/enter";

export const metadata: Metadata = { title: "Enter scores", referrer: "no-referrer" };

export default function EnterPage() {
  return <EnterView />;
}
