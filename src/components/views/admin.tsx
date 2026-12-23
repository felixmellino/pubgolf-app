"use client";

import Link from "next/link";
import { useState } from "react";
import { BarsSection } from "../admin/bars-section";
import { CatalogSection } from "../admin/catalog-section";
import { EventSection } from "../admin/event-section";
import { LogSection } from "../admin/log-section";
import { PlayersSection } from "../admin/players-section";
import { useEvent } from "../event-provider";
import { Segmented } from "../ui";

type Tab = "event" | "players" | "bars" | "rules" | "log";

export function AdminView() {
  const { admin, code } = useEvent();
  const [tab, setTab] = useState<Tab>("event");

  if (!admin) {
    return (
      <div className="pt-10 text-center">
        <h1 className="font-display text-2xl font-semibold">No admin access</h1>
        <p className="mt-2 text-muted">Open your admin link on this device.</p>
        <Link href={`/e/${code}`} className="mt-6 inline-block text-brand">
          Go to leaderboard
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="-mx-2 mb-6">
          <Segmented
            label="Admin section"
            value={tab}
            onChange={setTab}
            options={[
              { value: "event", label: "Event" },
              { value: "players", label: "Teams" },
              { value: "bars", label: "Route" },
              { value: "rules", label: "Penalties" },
              { value: "log", label: "Log" },
            ]}
          />
      </div>
      {tab === "event" && <EventSection />}
      {tab === "players" && <PlayersSection />}
      {tab === "bars" && <BarsSection />}
      {tab === "rules" && <CatalogSection />}
      {tab === "log" && <LogSection />}
    </div>
  );
}
