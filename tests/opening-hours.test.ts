import { describe, expect, it } from "vitest";
import { filterOpenNearbyBars } from "@/lib/opening-hours";
import type { NearbyBarResult } from "@/lib/places";

const now = new Date("2026-11-27T19:00:00Z");

function place(openingHours: string): NearbyBarResult {
  return {
    id: "node/1",
    name: "Test Bar",
    address: "",
    lat: 52.52,
    lng: 13.405,
    kind: "bar",
    openingHours,
    distanceMeters: 100,
  };
}

describe("filterOpenNearbyBars", () => {
  it("keeps places whose OSM hours say they are definitely open", () => {
    expect(filterOpenNearbyBars([place("Mo-Su 00:00-24:00")], "Europe/Berlin", now)).toHaveLength(1);
  });

  it("removes closed, unknown, and malformed opening hours", () => {
    const results = [place("Mo-Su off"), place("Mo-Su unknown"), place("not valid hours")];
    expect(filterOpenNearbyBars(results, "Europe/Berlin", now)).toHaveLength(0);
  });
});
