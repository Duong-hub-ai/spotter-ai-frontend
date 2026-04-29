import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getTrip } from "../api/tripsApi";
import TripResult from "../components/TripResult";

export default function TripDetailsPage() {
  const { tripId } = useParams();
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadTrip() {
      setLoading(true);
      setError("");
      try {
        const data = await getTrip(tripId);
        setTrip(data);
      } catch {
        setError("Failed to load saved trip.");
      } finally {
        setLoading(false);
      }
    }

    loadTrip();
  }, [tripId]);

  return (
    <div>
      <div className="mb-4">
        <Link
          to="/trips"
          className="inline-flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 sm:w-auto"
        >
          Back to Trips
        </Link>
      </div>

      {loading && <p className="text-slate-600">Loading trip details...</p>}
      {error && <p className="text-red-600">{error}</p>}
      {trip && <TripResult trip={trip} />}
    </div>
  );
}
