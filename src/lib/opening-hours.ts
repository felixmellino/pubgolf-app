import "server-only";
import OpeningHours from "opening_hours";
import type { NearbyBarResult } from "./places";

function wallClockTime(now: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return new Date(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"), value("second"));
}

/** Returns only OSM places whose opening hours say they are certainly open now. */
export function filterOpenNearbyBars(results: NearbyBarResult[], timeZone: string, now = new Date()): NearbyBarResult[] {
  const localNow = wallClockTime(now, timeZone);
  return results.filter((place) => {
    try {
      const hours = new OpeningHours(
        place.openingHours,
        { lat: String(place.lat), lon: String(place.lng) },
        { tag_key: "opening_hours", mode: undefined, map_value: undefined, warnings_severity: undefined, locale: undefined },
      );
      return hours.getState(localNow) && !hours.getUnknown(localNow);
    } catch {
      // Missing, malformed, or unsupported hours are not advertised as open.
      return false;
    }
  });
}
