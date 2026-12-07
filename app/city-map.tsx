"use client";

import { useEffect, useRef, useState } from "react";
import type { LocationCheck } from "../lib/location-check";

type MapReport = { id: string; title: string; category: string; status: string; latitude: number | null; longitude: number | null };

export function CityMap({ reports, check, selectedId, onSelect }: {
  reports: MapReport[]; check: LocationCheck | null; selectedId: string | null; onSelect: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<import("leaflet").Map | null>(null);
  const layer = useRef<import("leaflet").LayerGroup | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    async function mount() {
      const L = await import("leaflet");
      if (!active || !container.current || map.current) return;
      const instance = L.map(container.current, { scrollWheelZoom: false, zoomControl: true }).setView([40.73925, -73.99085], 15);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(instance);
      map.current = instance;
      layer.current = L.layerGroup().addTo(instance);
      setReady(true);
      setTimeout(() => instance.invalidateSize(), 0);
    }
    void mount();
    return () => { active = false; map.current?.remove(); map.current = null; layer.current = null; };
  }, []);

  useEffect(() => {
    let active = true;
    async function draw() {
      const L = await import("leaflet");
      if (!active || !map.current || !layer.current) return;
      layer.current.clearLayers();
      const points: import("leaflet").LatLngExpression[] = [];
      reports.filter((report) => report.latitude !== null && report.longitude !== null).forEach((report) => {
        const pos: [number, number] = [report.latitude!, report.longitude!];
        points.push(pos);
        L.circleMarker(pos, { radius: report.id === selectedId ? 10 : 7, color: "#fff", weight: 2, fillColor: report.status === "resolved" ? "#39a781" : "#6853d3", fillOpacity: 1 })
          .bindTooltip(report.title).on("click", () => onSelect(report.id)).addTo(layer.current!);
      });
      if (check?.latitude !== null && check?.latitude !== undefined && check.longitude !== null) {
        const center: [number, number] = [check.latitude, check.longitude];
        L.circle(center, { radius: 120, color: "#5e72cf", weight: 1, fillColor: "#7489e9", fillOpacity: .08, interactive: false }).addTo(layer.current);
        L.circleMarker(center, { radius: 10, color: "#fff", weight: 3, fillColor: "#2d4675", fillOpacity: 1 }).bindTooltip("Checked address").addTo(layer.current);
        check.assets.forEach((asset) => L.circleMarker([asset.latitude, asset.longitude], { radius: 5, color: "#fff", weight: 1, fillColor: "#17a890", fillOpacity: 1 }).bindTooltip(`Catch basin ${asset.id} · ${asset.distanceMeters} m`).addTo(layer.current!));
        map.current.setView(center, 16, { animate: true });
      } else if (points.length) {
        map.current.fitBounds(L.latLngBounds(points), { padding: [35, 35], maxZoom: 14 });
      }
    }
    void draw();
    return () => { active = false; };
  }, [reports, check, selectedId, onSelect, ready]);

  return <div ref={container} className="city-map-canvas" role="img" aria-label="Interactive map of checked address, public catch basins, and located reports" />;
}
