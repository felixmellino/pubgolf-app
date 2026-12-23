"use client";

import { useSearchParams } from "next/navigation";
import { adminSection } from "@/lib/admin-sections";
import { BarsSection } from "../admin/bars-section";
import { CatalogSection } from "../admin/catalog-section";
import { EventSection } from "../admin/event-section";
import { LogSection } from "../admin/log-section";
import { PlayersSection } from "../admin/players-section";
import { useEvent } from "../event-provider";
import { NoAdmin } from "../no-admin";

export function AdminView() {
  const { admin, code } = useEvent();
  const section = adminSection(useSearchParams().get("s"));

  if (!admin) return <NoAdmin code={code} />;
  if (section === "players") return <PlayersSection />;
  if (section === "bars") return <BarsSection />;
  if (section === "rules") return <CatalogSection />;
  if (section === "log") return <LogSection />;
  return <EventSection />;
}
