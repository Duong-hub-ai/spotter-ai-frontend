const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const suggestionCache = new Map();

function normalizeQuery(query) {
  return String(query || "").trim().toLowerCase();
}

function normalizeForMatch(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function getStateCode(address = {}) {
  const isoCode = String(address["ISO3166-2-lvl4"] || "").trim();
  if (isoCode.startsWith("US-") && isoCode.length === 5) {
    return isoCode.slice(3);
  }
  return "";
}

function formatSuggestion(item) {
  const address = item?.address || {};
  const locality =
    address.city ||
    address.town ||
    address.village ||
    address.municipality ||
    address.hamlet ||
    "";
  const state = getStateCode(address) || address.state || "";
  const country = address.country_code ? String(address.country_code).toUpperCase() : "";

  if (locality && state) {
    return country && country !== "US"
      ? `${locality}, ${state}, ${country}`
      : `${locality}, ${state}`;
  }

  const text = String(item?.display_name || "").trim();
  if (!text) return "";

  const parts = text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  return parts.slice(0, 3).join(", ");
}

export async function searchLocationSuggestions(query, { signal } = {}) {
  const rawQuery = String(query || "").trim();
  const normalized = normalizeQuery(rawQuery);
  if (normalized.length < 2) return [];
  const matchQuery = normalizeForMatch(rawQuery);

  if (suggestionCache.has(normalized)) {
    return suggestionCache.get(normalized);
  }

  const params = new URLSearchParams({
    q: rawQuery,
    format: "jsonv2",
    limit: "25",
    addressdetails: "1",
  });

  const response = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
    signal,
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`Location lookup failed (${response.status})`);
  }

  const data = await response.json();
  const suggestions = Array.from(
    new Set(
      (Array.isArray(data) ? data : [])
        .map(formatSuggestion)
        .filter((text) => text && normalizeForMatch(text).includes(matchQuery))
    )
  );

  suggestionCache.set(normalized, suggestions);
  return suggestions;
}
