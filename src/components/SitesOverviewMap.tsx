import { Fragment, useEffect } from "react";
import { MapContainer, TileLayer, Circle, CircleMarker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

export type OverviewSite = { id: string; name: string; code: string; city: string; lat: number; lng: number; radiusM: number; status: string };

const STATUS_HEX: Record<string, string> = { ACTIVE: "#10b981", ON_HOLD: "#f97316", COMPLETED: "#64748b" };

function Fit({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join("|");
  // Re-fit only when the set of sites changes, not on every parent render.
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 15);
    else if (points.length > 1) map.fitBounds(points, { padding: [50, 50] });
  }, [map, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** All sites on one map, colored by status. Clicking a site opens its editor. */
export default function SitesOverviewMap({ sites, onSelect }: { sites: OverviewSite[]; onSelect?: (id: string) => void }) {
  const points = sites.map((s) => [s.lat, s.lng] as [number, number]);
  return (
    <div className="card isolate overflow-hidden" style={{ height: 520 }}>
      <MapContainer center={points[0] ?? [27.7172, 85.324]} zoom={12} scrollWheelZoom style={{ height: "100%", width: "100%" }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {sites.map((s) => {
          const c = STATUS_HEX[s.status] ?? "#d97706";
          return (
            <Fragment key={s.id}>
              <Circle center={[s.lat, s.lng]} radius={s.radiusM} pathOptions={{ color: c, fillColor: c, fillOpacity: 0.12, weight: 1.5 }} />
              <CircleMarker center={[s.lat, s.lng]} radius={9} pathOptions={{ color: "#fff", weight: 2.5, fillColor: c, fillOpacity: 1 }}>
                <Popup>
                  <strong>{s.name}</strong>
                  <br />
                  <span style={{ color: "#64748b" }}>{s.code} · {s.city}</span>
                  <br />
                  Check-in zone: {s.radiusM} m
                  {onSelect && (
                    <>
                      <br />
                      <button type="button" style={{ marginTop: 6, color: "#b45309", fontWeight: 600 }} onClick={() => onSelect(s.id)}>
                        Edit site →
                      </button>
                    </>
                  )}
                </Popup>
              </CircleMarker>
            </Fragment>
          );
        })}
        <Fit points={points} />
      </MapContainer>
    </div>
  );
}
