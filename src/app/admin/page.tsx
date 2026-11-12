import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminLinkView } from "@/components/views/admin-link";

export const metadata: Metadata = { title: "Admin-Zugang", referrer: "no-referrer", robots: { index: false } };

export default function AdminLinkPage() {
  return (
    <Suspense>
      <AdminLinkView />
    </Suspense>
  );
}
