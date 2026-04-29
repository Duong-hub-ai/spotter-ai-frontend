import axios from "axios";

const RAW_API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "/api";

function resolveApiBaseUrl() {
  const normalized = String(RAW_API_BASE_URL || "").trim().replace(/\/+$/, "");
  if (typeof window === "undefined") return normalized;

  // Prevent mixed-content failures when frontend is served over HTTPS.
  if (window.location.protocol === "https:" && normalized.startsWith("http://")) {
    return `https://${normalized.slice("http://".length)}`;
  }

  return normalized;
}

const API_BASE_URL = resolveApiBaseUrl();

export async function createTrip(payload) {
  const response = await axios.post(`${API_BASE_URL}/trips/`, payload);
  return response.data;
}

export async function getTrips() {
  const response = await axios.get(`${API_BASE_URL}/trips/`);
  return response.data;
}

export async function getTrip(id) {
  const response = await axios.get(`${API_BASE_URL}/trips/${id}/`);
  return response.data;
}

export async function deleteTrip(id) {
  await axios.delete(`${API_BASE_URL}/trips/${id}/`);
}

export async function askSpotterChatbot(payload) {
  const response = await axios.post(`${API_BASE_URL}/chatbot/`, payload);
  return response.data;
}
