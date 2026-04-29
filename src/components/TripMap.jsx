import { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";

const FALLBACK_CENTER = [39.8283, -98.5795];
const GEOCODE_CACHE_KEY = "trip-map-geocode-cache-v1";
const geocodeCache = new Map();
let geocodeCacheLoaded = false;
const ALLOWED_COUNTRY_CODES = ["us", "ca"];

function normalizeStopLabel(stop) {
  if (!stop?.stop_type) return "Stop";
  return stop.stop_type
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function getLocationCacheKey(locationName) {
  return locationName.trim().toLowerCase().replace(/\s+/g, " ");
}

function isValidPoint(point) {
  return (
    Number.isFinite(point?.lat) &&
    Number.isFinite(point?.lon) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lon) <= 180
  );
}

function isInAllowedRegion(point) {
  // Coarse North America bounds to reject obvious outliers (e.g. South America).
  return (
    isValidPoint(point) &&
    point.lat >= 7 &&
    point.lat <= 84 &&
    point.lon >= -170 &&
    point.lon <= -50
  );
}

function loadGeocodeCacheFromStorage() {
  if (geocodeCacheLoaded) return;
  geocodeCacheLoaded = true;

  if (typeof window === "undefined") return;

  try {
    const raw = window.localStorage.getItem(GEOCODE_CACHE_KEY);
    if (!raw) return;

    const parsed = JSON.parse(raw);
    Object.entries(parsed).forEach(([key, value]) => {
      if (isInAllowedRegion(value)) {
        geocodeCache.set(key, value);
      }
    });
  } catch {
    // Ignore bad cache payloads and continue with in-memory caching.
  }
}

function persistGeocodeCache() {
  if (typeof window === "undefined") return;

  try {
    const entries = Array.from(geocodeCache.entries()).slice(-300);
    const serialized = Object.fromEntries(entries);
    window.localStorage.setItem(GEOCODE_CACHE_KEY, JSON.stringify(serialized));
  } catch {
    // Ignore quota and storage access errors.
  }
}

function createNumberedIcon(index) {
  return L.divIcon({
    className: "",
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:#0f172a;color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.35);">${index}</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 24],
    popupAnchor: [0, -28],
  });
}

function buildStraightLine(points) {
  return points.map((point) => [point.lat, point.lon]);
}

function dedupePoints(points) {
  const unique = [];
  const seen = new Set();

  points.forEach((point) => {
    const key = `${point.lat.toFixed(5)},${point.lon.toFixed(5)}`;
    if (seen.has(key)) return;
    seen.add(key);
    unique.push(point);
  });

  return unique;
}

function getKeyRoutePoints(points) {
  if (points.length <= 2) return points;

  const keyPattern = /(current|pickup|dropoff|origin|destination|start|end)/i;
  const keyPoints = points.filter((point) => keyPattern.test(point.stopTypeRaw || ""));
  const merged = [points[0], ...keyPoints, points[points.length - 1]];

  return dedupePoints(merged);
}

function spreadOverlappingMarkers(points) {
  const groupedByCoord = new Map();

  points.forEach((point, index) => {
    const key = `${point.lat.toFixed(5)},${point.lon.toFixed(5)}`;
    const group = groupedByCoord.get(key) || [];
    group.push({ point, index });
    groupedByCoord.set(key, group);
  });

  const spread = [...points];

  groupedByCoord.forEach((group) => {
    if (group.length === 1) {
      const { point, index } = group[0];
      spread[index] = { ...point, renderLat: point.lat, renderLon: point.lon };
      return;
    }

    const radiusMeters = 90;

    group.forEach(({ point, index }, markerOffset) => {
      const angle = (2 * Math.PI * markerOffset) / group.length;
      const latOffset = (radiusMeters / 111320) * Math.sin(angle);
      const lonScale = Math.cos((point.lat * Math.PI) / 180) || 0.01;
      const lonOffset = (radiusMeters / (111320 * lonScale)) * Math.cos(angle);

      spread[index] = {
        ...point,
        renderLat: point.lat + latOffset,
        renderLon: point.lon + lonOffset,
      };
    });
  });

  return spread;
}

async function geocodeLocation(locationName) {
  loadGeocodeCacheFromStorage();

  const cacheKey = getLocationCacheKey(locationName);
  const cached = geocodeCache.get(cacheKey);
  if (cached && isInAllowedRegion(cached)) {
    return cached;
  }
  if (cached && !isInAllowedRegion(cached)) {
    geocodeCache.delete(cacheKey);
    persistGeocodeCache();
  }

  const params = new URLSearchParams({
    q: locationName,
    format: "jsonv2",
    limit: "5",
    countrycodes: ALLOWED_COUNTRY_CODES.join(","),
  });

  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
    {
      headers: {
        Accept: "application/json",
      },
    }
  );
  if (!response.ok) {
    throw new Error(`Geocoding request failed (${response.status})`);
  }

  const data = await response.json();
  if (!data.length) return null;

  const firstValid = data
    .map((item) => ({
      lat: Number(item.lat),
      lon: Number(item.lon),
    }))
    .find((point) => isInAllowedRegion(point));

  if (!firstValid) return null;

  geocodeCache.set(cacheKey, firstValid);
  persistGeocodeCache();

  return firstValid;
}

async function fetchRoute(points) {
  const validPoints = dedupePoints(points.filter(isValidPoint));
  if (validPoints.length < 2) return null;

  const coordinates = validPoints.map((point) => `${point.lon},${point.lat}`).join(";");
  const params = new URLSearchParams({
    overview: "full",
    geometries: "geojson",
  });

  const url = `https://router.project-osrm.org/route/v1/driving/${coordinates}?${params.toString()}`;
  const response = await fetch(url);
  if (!response.ok) {
    let details = "";
    try {
      details = await response.text();
    } catch {
      details = "";
    }
    throw new Error(
      `Routing request failed (${response.status})${
        details ? `: ${details.slice(0, 120)}` : ""
      }`
    );
  }

  const data = await response.json();
  const coords = data?.routes?.[0]?.geometry?.coordinates;
  if (!coords?.length) return null;

  return coords.map(([lon, lat]) => [lat, lon]);
}

function FitToMarkers({ markers }) {
  const map = useMap();

  useEffect(() => {
    if (!markers?.length) return;

    const bounds = L.latLngBounds(
      markers.map((m) => [m.renderLat ?? m.lat, m.renderLon ?? m.lon])
    );
    map.fitBounds(bounds, { padding: [24, 24] });
  }, [map, markers]);

  return null;
}

export default function TripMap({ stops = [] }) {
  const [markers, setMarkers] = useState([]);
  const [routeLine, setRouteLine] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const orderedStops = useMemo(() => {
    return stops.filter((stop) => stop?.location_name);
  }, [stops]);

  useEffect(() => {
    let cancelled = false;

    async function buildMapData() {
      if (!orderedStops.length) {
        setMarkers([]);
        setRouteLine(null);
        return;
      }

      setLoading(true);
      setError("");
      setNotice("");

      try {
        const geocoded = await Promise.allSettled(
          orderedStops.map(async (stop) => {
            const point = await geocodeLocation(stop.location_name);
            if (!point) return null;

            return {
              id: stop.id ?? stop.location_name,
              stopTypeRaw: stop.stop_type || "",
              stopType: normalizeStopLabel(stop),
              locationName: stop.location_name,
              durationMinutes: stop.duration_minutes ?? 0,
              lat: point.lat,
              lon: point.lon,
            };
          })
        );

        const validMarkers = geocoded
          .filter((result) => result.status === "fulfilled")
          .map((result) => result.value)
          .filter(Boolean);
        const renderedMarkers = spreadOverlappingMarkers(validMarkers);

        let line = null;
        let routeNotice = "";
        let routeError = "";

        if (validMarkers.length >= 2) {
          try {
            line = await fetchRoute(validMarkers);
          } catch (fullRouteError) {
            routeError = fullRouteError.message || "Full route failed";
          }

          if (!line) {
            const keyPoints = getKeyRoutePoints(validMarkers);

            if (keyPoints.length >= 2) {
              try {
                line = await fetchRoute(keyPoints);
                routeNotice = "Using fallback route between key trip points.";
              } catch (keyRouteError) {
                routeError = keyRouteError.message || routeError;
              }

              if (!line) {
                line = buildStraightLine(keyPoints);
                routeNotice =
                  "Route service unavailable, showing straight-line fallback between key points.";
              }
            } else {
              line = buildStraightLine(validMarkers);
              routeNotice =
                "Route service unavailable, showing straight-line fallback.";
            }
          }
        }

        if (!cancelled) {
          setMarkers(renderedMarkers);
          setRouteLine(line);
          if (!validMarkers.length) {
            setError("Could not geocode any stop locations.");
          } else if (routeError && !line) {
            setError(routeError);
          }
          setNotice(routeNotice);
        }
      } catch (mapError) {
        if (!cancelled) {
          setMarkers([]);
          setRouteLine(null);
          setError(mapError.message || "Failed to load map");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    buildMapData();

    return () => {
      cancelled = true;
    };
  }, [orderedStops]);

  return (
    <section className="rounded-2xl border border-cyan-300/20 bg-white/95 p-4 shadow-xl shadow-black/25 backdrop-blur sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-slate-900">Route Map</h2>
        <p className="text-xs text-slate-500">
          Free map stack: OpenStreetMap + OSRM
        </p>
      </div>

      {loading && <p className="mt-3 text-sm text-slate-600">Loading map...</p>}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {notice && <p className="mt-3 text-sm text-amber-700">{notice}</p>}

      <div className="mt-4 h-[320px] overflow-hidden rounded-xl border border-cyan-300/25 sm:h-[380px] md:h-[420px]">
        <MapContainer
          center={FALLBACK_CENTER}
          zoom={4}
          className="h-full w-full"
          scrollWheelZoom
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <FitToMarkers markers={markers} />

          {markers.map((marker, index) => (
            <Marker
              key={`${marker.id}-${index}`}
              position={[marker.renderLat ?? marker.lat, marker.renderLon ?? marker.lon]}
              icon={createNumberedIcon(index + 1)}
            >
              <Tooltip direction="right" offset={[12, 0]} permanent>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-800">
                    {marker.locationName}
                  </span>
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#0A122A] px-1 text-[10px] font-bold text-white">
                    {index + 1}
                  </span>
                </div>
              </Tooltip>
              <Popup>
                <div className="space-y-1">
                  <div className="font-semibold text-slate-900">
                    Stop {index + 1}: {marker.stopType}
                  </div>
                  <div className="text-sm text-slate-800">{marker.locationName}</div>
                  {marker.durationMinutes > 0 && (
                    <div className="text-xs text-slate-600">
                      Duration: {marker.durationMinutes} min
                    </div>
                  )}
                </div>
              </Popup>
            </Marker>
          ))}

          {routeLine?.length > 1 && (
            <Polyline positions={routeLine} pathOptions={{ color: "#1d4ed8", weight: 4 }} />
          )}
        </MapContainer>
      </div>
    </section>
  );
}
