import type { Metadata } from "next";
import { PenaltiesView } from "@/components/views/penalties";

export const metadata: Metadata = { title: "Penalties" };

export default function PenaltiesPage() {
  return <PenaltiesView />;
}
