import type { Metadata } from "next";
import { RouteView } from "@/components/views/route";

export const metadata: Metadata = { title: "Route" };

export default function RoutePage() {
  return <RouteView />;
}
