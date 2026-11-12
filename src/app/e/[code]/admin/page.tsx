import type { Metadata } from "next";
import { AdminView } from "@/components/views/admin";

export const metadata: Metadata = { title: "Admin", referrer: "no-referrer" };

export default function AdminPage() {
  return <AdminView />;
}
