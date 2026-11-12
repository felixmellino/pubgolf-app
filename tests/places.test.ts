import { describe, expect, it } from "vitest";
import { parseNominatim, parsePhoton } from "@/lib/places";

describe("place search parsing", () => {
  it("normalizes Photon results and puts bars first", () => {
    const res = parsePhoton({
      features: [
        { geometry: { coordinates: [13.4, 52.5] }, properties: { osm_type: "W", osm_id: 1, osm_value: "restaurant", name: "Molly Grill", city: "Berlin" } },
        {
          geometry: { coordinates: [13.447, 52.511] },
          properties: { osm_type: "N", osm_id: 3644435051, osm_value: "bar", name: "Molly Malones", street: "Torellstraße", housenumber: "1", postcode: "10243", city: "Berlin" },
        },
        { properties: { name: "no geometry" } },
      ],
    });
    expect(res).toEqual([
      { id: "N/3644435051", name: "Molly Malones", address: "Torellstraße 1, 10243 Berlin", lat: 52.511, lng: 13.447, kind: "bar" },
      { id: "W/1", name: "Molly Grill", address: "Berlin", lat: 52.5, lng: 13.4, kind: "restaurant" },
    ]);
  });

  it("normalizes Nominatim results", () => {
    const res = parseNominatim([
      {
        osm_type: "node",
        osm_id: 3644435051,
        lat: "52.5111639",
        lon: "13.4470038",
        type: "bar",
        name: "Molly Malones",
        display_name: "Molly Malones, 1, Torellstraße, Berlin",
        address: { road: "Torellstraße", house_number: "1", postcode: "10243", city: "Berlin" },
      },
      { lat: "x", lon: "y" },
    ]);
    expect(res).toEqual([
      { id: "node/3644435051", name: "Molly Malones", address: "Torellstraße 1, 10243 Berlin", lat: 52.5111639, lng: 13.4470038, kind: "bar" },
    ]);
  });

  it("tolerates garbage", () => {
    expect(parsePhoton(null)).toEqual([]);
    expect(parseNominatim({ error: "x" })).toEqual([]);
  });
});
