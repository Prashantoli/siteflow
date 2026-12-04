import { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Circle, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export type PickedPlace = { address: string; city: string };

type Props = {
  lat: number | null;
  lng: number | null;
  radiusM: number;
  /** Where to start when no point is chosen yet. */
  fallbackCenter: [number, number];
  /** If given (and no point is chosen yet), the map opens fitted to these points: e.g. existing sites. */
  fallbackBounds?: [number, number][];
  onChange: (lat: number, lng: number) => void;
  /** Called with a human-readable address after the pin moves (reverse geocoded). */
  onPlace?: (place: PickedPlace) => void;
  height?: number;
};

type SearchHit = { display_name: string; lat: string; lon: string };

// Inline-SVG pin: avoids Leaflet's default PNG icons, which break under bundlers.
const pinIcon = L.divIcon({
  className: "",
  html: `<svg width="34" height="44" viewBox="0 0 34 44" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 4px rgba(15,23,42,.35))">
    <path d="M17 0C7.6 0 0 7.5 0 16.8 0 29.4 17 44 17 44s17-14.6 17-27.2C34 7.5 26.4 0 17 0z" fill="#d97706"/>
    <circle cx="17" cy="16.5" r="6.5" fill="#fff"/></svg>`,
  iconSize: [34, 44],
  iconAnchor: [17, 44],
});

const NOMINATIM = "https://nominatim.openstreetmap.org";

async function reverseGeocode(lat: number, lng: number): Promise<PickedPlace | null> {
  try {
    const r = await fetch(`${NOMINATIM}/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lng}`, {
      headers: { "Accept-Language": "en" },
    });
    if (!r.ok) return null;
    const d = await r.json();
    const a = d.address ?? {};
    const city = a.city || a.town || a.municipality || a.village || a.county || a.state_district || a.state || "";
    const street = [a.house_number, a.road].filter(Boolean).join(" ");
    const locality = a.neighbourhood || a.suburb || a.quarter || a.city_district || "";
    const address = [street, locality].filter(Boolean).join(", ") || String(d.display_name ?? "").split(",").slice(0, 3).join(",").trim();
    return { address, city };
  } catch {
    return null;
  }
}

function ClickToPlace({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

/** Imperative access to the map from outside MapContainer. */
function MapRef({ onReady, fitTo }: { onReady: (m: L.Map) => void; fitTo?: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    onReady(map);
    // The modal animates in; recompute size once layout settles.
    const t = setTimeout(() => {
      map.invalidateSize();
      if (fitTo && fitTo.length > 1) map.fitBounds(fitTo, { padding: [40, 40], maxZoom: 13 });
    }, 150);
    return () => clearTimeout(t);
  }, [map, onReady]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function SiteLocationPicker({ lat, lng, radiusM, fallbackCenter, fallbackBounds, onChange, onPlace, height = 340 }: Props) {
  const mapRef = useRef<L.Map | null>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState("");
  const [satellite, setSatellite] = useState(false);
  const hasPoint = lat != null && lng != null;

  const setReady = useRef((m: L.Map) => {
    mapRef.current = m;
  }).current;

  function place(la: number, ln: number, zoom?: number) {
    onChange(la, ln);
    setNotice("");
    const map = mapRef.current;
    if (map) {
      // A click from far out zooms in, so the check-in circle is actually visible.
      const target = zoom ?? (map.getZoom() < 15 ? 16 : undefined);
      if (target) map.flyTo([la, ln], target, { duration: 0.8 });
    }
    if (onPlace) reverseGeocode(la, ln).then((p) => p && onPlace(p));
  }

  async function search() {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setHits([]);
    setNotice("");
    try {
      const r = await fetch(`${NOMINATIM}/search?format=jsonv2&limit=6&q=${encodeURIComponent(q)}`, {
        headers: { "Accept-Language": "en" },
      });
      const d: SearchHit[] = r.ok ? await r.json() : [];
      if (d.length === 0) setNotice("No places found. Try a different name, or click on the map.");
      setHits(d);
    } catch {
      setNotice("Search is unavailable right now. You can still click on the map.");
    }
    setSearching(false);
  }

  function locateMe() {
    if (!navigator.geolocation) {
      setNotice("Your browser can't share its location.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        place(pos.coords.latitude, pos.coords.longitude, 17);
      },
      () => {
        setLocating(false);
        setNotice("Couldn't get your location. Allow location access, or search instead.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  // Fit the geofence in view when the radius changes a lot.
  useEffect(() => {
    if (!hasPoint || !mapRef.current) return;
    const bounds = L.latLng(lat!, lng!).toBounds(radiusM * 2.6);
    const map = mapRef.current;
    if (!map.getBounds().contains(bounds)) map.fitBounds(bounds, { animate: true });
  }, [radiusM]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="isolate overflow-hidden rounded-xl border border-slate-200">
      {/* Search bar */}
      <div className="relative border-b border-slate-200 bg-slate-50 p-2">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
            <input
              className="input !pl-9"
              placeholder="Search a place, street or landmark…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault(); // don't submit the surrounding site form
                  search();
                }
              }}
            />
          </div>
          <button type="button" className="btn-outline" onClick={search} disabled={searching}>
            {searching ? "Searching…" : "Search"}
          </button>
          <button type="button" className="btn-outline" onClick={locateMe} disabled={locating} title="Use my current location">
            {locating ? "Locating…" : "📍 My location"}
          </button>
        </div>
        {hits.length > 0 && (
          <ul className="absolute left-2 right-2 top-full z-[1000] mt-1 max-h-60 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
            {hits.map((h, i) => (
              <li key={i}>
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-brand-50"
                  onClick={() => {
                    setHits([]);
                    setQuery(h.display_name.split(",")[0]);
                    place(parseFloat(h.lat), parseFloat(h.lon), 17);
                  }}
                >
                  {h.display_name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Map */}
      <div className="relative" style={{ height }}>
        <MapContainer
          center={hasPoint ? [lat!, lng!] : fallbackCenter}
          zoom={hasPoint ? 16 : 12}
          scrollWheelZoom
          style={{ height: "100%", width: "100%", cursor: "crosshair" }}
        >
          {satellite ? (
            <TileLayer
              attribution="Tiles &copy; Esri"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              maxZoom={19}
            />
          ) : (
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              maxZoom={19}
            />
          )}
          <MapRef onReady={setReady} fitTo={hasPoint ? undefined : fallbackBounds} />
          <ClickToPlace onPick={(a, b) => place(a, b)} />
          {hasPoint && (
            <>
              <Circle
                center={[lat!, lng!]}
                radius={radiusM}
                pathOptions={{ color: "#d97706", fillColor: "#f59e0b", fillOpacity: 0.15, weight: 2, dashArray: "6 4" }}
              />
              <Marker
                position={[lat!, lng!]}
                icon={pinIcon}
                draggable
                eventHandlers={{
                  dragend: (e) => {
                    const p = (e.target as L.Marker).getLatLng();
                    place(p.lat, p.lng);
                  },
                }}
              />
            </>
          )}
        </MapContainer>

        <button
          type="button"
          onClick={() => setSatellite((s) => !s)}
          className="absolute right-3 top-3 z-[1000] rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow hover:bg-white"
        >
          {satellite ? "🗺️ Map" : "🛰️ Satellite"}
        </button>

        {!hasPoint && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-[1000] flex justify-center">
            <span className="rounded-full bg-slate-900/80 px-4 py-2 text-xs font-medium text-white shadow-lg">
              👆 Click on the map to drop the site pin
            </span>
          </div>
        )}
      </div>

      {(notice || hasPoint) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs">
          {notice ? (
            <span className="text-orange-700">{notice}</span>
          ) : (
            <span className="text-slate-500">Drag the pin to fine-tune. The shaded circle is the check-in zone.</span>
          )}
          {hasPoint && (
            <span className="font-mono text-slate-400">
              {lat!.toFixed(5)}, {lng!.toFixed(5)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
