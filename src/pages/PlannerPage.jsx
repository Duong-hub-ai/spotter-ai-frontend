import { useEffect, useState } from "react";
import { createTrip } from "../api/tripsApi";
import LocationSelect from "../components/LocationSelect";
import TripResult from "../components/TripResult";

export default function PlannerPage() {
  const [form, setForm] = useState({
    current_location: "Chicago, IL",
    pickup_location: "St. Louis, MO",
    dropoff_location: "Dallas, TX",
    current_cycle_used: 12,
  });

  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!trip) return;

    const timer = window.setTimeout(() => {
      document
        .getElementById("trip-summary-section")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);

    return () => window.clearTimeout(timer);
  }, [trip]);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setTrip(null);

    try {
      const data = await createTrip({
        ...form,
        current_cycle_used: Number(form.current_cycle_used),
      });
      setTrip(data);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to create trip");
    } finally {
      setLoading(false);
    }
  }

  function updateField(e) {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  }

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl md:text-4xl">
        ELD Trip Planner
      </h1>

      <p className="mt-2 text-sm text-white/85 sm:text-base">
        Generate route stops and HOS daily logs for a property-carrying driver.
      </p>

      <form
        onSubmit={handleSubmit}
        className="mt-5 grid gap-4 rounded-2xl border border-cyan-300/20 bg-white/95 p-4 shadow-xl shadow-black/25 backdrop-blur sm:mt-6 sm:p-6"
      >
        <div className="grid gap-4 md:grid-cols-2">
          <LocationSelect
            label="Current Location"
            name="current_location"
            value={form.current_location}
            onChange={updateField}
          />

          <LocationSelect
            label="Pickup Location"
            name="pickup_location"
            value={form.pickup_location}
            onChange={updateField}
          />

          <LocationSelect
            label="Dropoff Location"
            name="dropoff_location"
            value={form.dropoff_location}
            onChange={updateField}
          />

          <Input
            label="Current Cycle Used (Hours)"
            name="current_cycle_used"
            type="number"
            value={form.current_cycle_used}
            onChange={updateField}
          />
        </div>

        <button
          disabled={loading}
          className="w-full rounded-xl bg-[#0A122A] px-5 py-3 font-semibold text-white shadow-md shadow-black/30 transition hover:bg-[#0d193a] disabled:opacity-60 sm:w-auto"
        >
          {loading ? "Generating..." : "Generate Trip Plan"}
        </button>

        {error && <p className="text-sm font-medium text-red-600">{error}</p>}
      </form>

      {trip && <TripResult trip={trip} />}
    </>
  );
}

function Input({ label, ...props }) {
  return (
    <label className="grid gap-2">
      <span className="font-medium text-slate-800">{label}</span>
      <input
        {...props}
        className="rounded-xl border border-slate-300 px-4 py-3 text-slate-800 outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-400/30"
      />
    </label>
  );
}
