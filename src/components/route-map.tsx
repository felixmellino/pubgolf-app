"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import { useEffect, useRef } from "react";
import { hasCoords } from "@/lib/format";
import type { BarRow } from "@/lib/types";

/**
 * Route map: OpenFreeMap vector tiles (free, no key, made for apps; data ©
 * OpenStreetMap) in the light "Positron" style, numbered pins in route order
 * and a dashed line between stops.
 */
const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
// Served from public/ (copied by scripts/copy-maplibre-worker.mjs before dev/build).
maplibregl.setWorkerUrl("/vendor/maplibre-gl-worker.mjs");

const PIN = {
  current: { bg: "#c6f135", fg: "#0f1311", size: 34, font: 15 },
  todo: { bg: "#0f1311", fg: "#ffffff", size: 28, font: 13 },
  done: { bg: "#b9beb8", fg: "#ffffff", size: 28, font: 13 },
} as const;

function pinElement(n: number, state: keyof typeof PIN): HTMLElement {
  const p = PIN[state];
  const el = document.createElement("div");
  el.textContent = String(n);
  Object.assign(el.style, {
    width: `${p.size}px`,
    height: `${p.size}px`,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "9999px",
    border: "2px solid #fff",
    background: p.bg,
    color: p.fg,
    font: `600 ${p.font}px/1 system-ui, sans-serif`,
    boxShadow: "0 2px 6px rgba(15,19,17,.25)",
    cursor: "pointer",
  });
  return el;
}

function popupContent(n: number, bar: BarRow): HTMLElement {
  // Built with textContent: bar names come from user input.
  const root = document.createElement("div");
  root.style.font = "13px/1.35 system-ui, sans-serif";
  const title = document.createElement("strong");
  title.textContent = `${n}. ${bar.name}`;
  root.appendChild(title);
  if (bar.drink) {
    const drink = document.createElement("div");
    drink.textContent = bar.drink;
    drink.style.color = "#5b625d";
    root.appendChild(drink);
  }
  return root;
}

export default function RouteMap({ bars, currentId, height = 260 }: { bars: BarRow[]; currentId: string | null; height?: number }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);

  const located = bars.map((bar, i) => ({ bar, n: i + 1, i })).filter((x) => hasCoords(x.bar));
  const currentIdx = bars.findIndex((b) => b.id === currentId);
  // Stable key so the map only updates when something on it actually changed.
  const key = JSON.stringify([located.map((x) => [x.bar.id, x.bar.lat, x.bar.lng, x.bar.name, x.bar.drink]), currentIdx]);

  // Create the map once.
  useEffect(() => {
    if (!container.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: container.current,
      style: STYLE_URL,
      center: [10, 51],
      zoom: 5,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      // On phones: one finger scrolls the page, two fingers move the map.
      cooperativeGestures: true,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
    map.touchZoomRotate.disableRotation();
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Draw pins, line and fit the view whenever the route changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const points = located.map((x) => [x.bar.lng as number, x.bar.lat as number] as [number, number]);

    markers.current.forEach((m) => m.remove());
    markers.current = located.map(({ bar, n, i }) => {
      const state = i === currentIdx ? "current" : currentIdx >= 0 && i < currentIdx ? "done" : "todo";
      return new maplibregl.Marker({ element: pinElement(n, state) })
        .setLngLat([bar.lng as number, bar.lat as number])
        .setPopup(new maplibregl.Popup({ offset: 18, closeButton: false }).setDOMContent(popupContent(n, bar)))
        .addTo(map);
    });

    const drawLine = () => {
      const data: GeoJSON.Feature<GeoJSON.LineString> = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: points } };
      const source = map.getSource("route") as maplibregl.GeoJSONSource | undefined;
      if (source) source.setData(data);
      else {
        map.addSource("route", { type: "geojson", data });
        map.addLayer({
          id: "route-line",
          type: "line",
          source: "route",
          paint: { "line-color": "#0f1311", "line-width": 2, "line-opacity": 0.45, "line-dasharray": [2, 2] },
        });
      }
    };
    if (map.isStyleLoaded()) drawLine();
    else map.once("load", drawLine);

    if (points.length === 1) map.jumpTo({ center: points[0], zoom: 15.5 });
    else if (points.length > 1) {
      const bounds = points.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(points[0], points[0]));
      map.fitBounds(bounds, { padding: 40, maxZoom: 16.5, duration: 0 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` captures everything drawn
  }, [key]);

  return (
    // `isolate` keeps the map's internal z-indexes below the sticky header and bottom nav.
    <div
      ref={container}
      className="isolate overflow-hidden rounded-[var(--radius-card)] bg-surface-2 shadow-[var(--shadow-card)]"
      style={{ height }}
      role="region"
      aria-label="Map of the route"
    />
  );
}
