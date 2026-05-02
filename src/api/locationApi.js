const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const suggestionCache = new Map();

function normalizeQuery(query) {
  return String(query || "").trim().toLowerCase();
}

function formatSuggestion(item) {
  const text = String(item?.display_name || "").trim();
  if (!text) return "";

  const parts = text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  return parts.slice(0, 3).join(", ");
}

export async function searchLocationSuggestions(query, { signal } = {}) {
  const normalized = normalizeQuery(query);
  if (normalized.length < 2) return [];

  if (suggestionCache.has(normalized)) {
    return suggestionCache.get(normalized);
  }

  const params = new URLSearchParams({
    q: normalized,
    format: "jsonv2",
    limit: "25",
    addressdetails: "0",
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
        .filter((text) => text && text.toLowerCase().includes(normalized))
    )
  );

  suggestionCache.set(normalized, suggestions);
  return suggestions;
}
