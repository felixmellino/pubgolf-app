"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import { hasCoords } from "@/lib/format";
import type { BarRow } from "@/lib/types";

type Located = BarRow & { lat: number; lng: number };

const PIN_COLORS = {
  current: { bg: "#c6f135", fg: "#0f1311" },
  todo: { bg: "#0f1311", fg: "#ffffff" },
  done: { bg: "#b9beb8", fg: "#ffffff" },
} as const;

function pinIcon(n: number, state: "current" | "done" | "todo"): L.DivIcon {
  const size = state === "current" ? 34 : 28;
  const { bg, fg } = PIN_COLORS[state];
  // Inline styles: the pin markup lives inside Leaflet, outside React/Tailwind.
  const style = [
    `width:${size}px`,
    `height:${size}px`,
    "display:flex",
    "align-items:center",
    "justify-content:center",
    "border-radius:9999px",
    "border:2px solid #fff",
    `background:${bg}`,
    `color:${fg}`,
    `font:600 ${state === "current" ? 15 : 13}px/1 system-ui, sans-serif`,
    "box-shadow:0 2px 6px rgba(15,19,17,.25)",
  ].join(";");
  return L.divIcon({
    className: "",
    html: `<div style="${style}">${n}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join("|");
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 16);
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 17 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refit only when the set of points changes
  }, [map, key]);
  return null;
}

/** OpenStreetMap map (desaturated) with numbered pins in route order. */
export default function RouteMap({ bars, currentId, height = 260 }: { bars: BarRow[]; currentId: string | null; height?: number }) {
  const currentIdx = bars.findIndex((b) => b.id === currentId);
  const located = useMemo(
    () =>
      bars
        .map((b, i) => ({ bar: b, n: i + 1, i }))
        .filter((x): x is { bar: Located; n: number; i: number } => hasCoords(x.bar)),
    [bars],
  );
  const points = located.map((x) => [x.bar.lat, x.bar.lng] as [number, number]);
  if (located.length === 0) return null;

  return (
    // `isolate` keeps Leaflet's internal z-indexes below the sticky header and bottom nav.
    <div className="isolate overflow-hidden rounded-[var(--radius-card)] shadow-[var(--shadow-card)]" style={{ height }}>
      {/* Calm, mostly grey map so the pins carry the color. */}
      <style>{`.pg-tiles{filter:grayscale(.85) contrast(.92) brightness(1.06)}.leaflet-container{font-family:inherit}.leaflet-popup-content-wrapper{border-radius:14px}`}</style>
      <MapContainer center={points[0]} zoom={15} scrollWheelZoom={false} attributionControl className="size-full" style={{ background: "#f3f4f1" }}>
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          className="pg-tiles"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
        {points.length > 1 && <Polyline positions={points} pathOptions={{ color: "#0f1311", weight: 2, opacity: 0.4, dashArray: "6 6" }} />}
        {located.map(({ bar, n, i }) => {
          const state = i === currentIdx ? "current" : currentIdx >= 0 && i < currentIdx ? "done" : "todo";
          return (
            <Marker key={bar.id} position={[bar.lat, bar.lng]} icon={pinIcon(n, state)} zIndexOffset={state === "current" ? 1000 : 0}>
              <Popup>
                <strong>
                  {n}. {bar.name}
                </strong>
                {bar.drink && (
                  <>
                    <br />
                    {bar.drink}
                  </>
                )}
              </Popup>
            </Marker>
          );
        })}
        <FitBounds points={points} />
      </MapContainer>
    </div>
  );
}
