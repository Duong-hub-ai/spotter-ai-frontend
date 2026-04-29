import EldLogSheet from "./EldLogSheet";
import TripMap from "./TripMap";

function getLogTerminalStatus(log) {
  const entries = Array.isArray(log?.entries) ? log.entries : [];
  if (!entries.length) return null;

  const sorted = [...entries].sort(
    (a, b) => new Date(a.end_time).getTime() - new Date(b.end_time).getTime()
  );
  return sorted[sorted.length - 1]?.status || null;
}

export default function TripResult({ trip }) {
  const orderedDailyLogs = [...(trip.daily_logs || [])].sort(
    (a, b) => new Date(a.log_date).getTime() - new Date(b.log_date).getTime()
  );

  return (
    <div id="trip-summary-section" className="mt-8 space-y-6">
      <section className="rounded-2xl border border-cyan-300/20 bg-white/95 p-4 shadow-xl shadow-black/25 backdrop-blur sm:p-6">
        <h2 className="text-xl font-bold text-slate-900">Trip Summary</h2>

        <div className="mt-4 grid gap-3 sm:gap-4 md:grid-cols-3">
          <Stat label="Distance" value={`${trip.total_distance_miles} miles`} />
          <Stat label="Drive Time" value={`${trip.estimated_drive_hours} hrs`} />
          <Stat label="Logs" value={trip.daily_logs?.length || 0} />
        </div>
      </section>

      <TripMap stops={trip.stops} />

      <section className="rounded-2xl border border-cyan-300/20 bg-white/95 p-4 shadow-xl shadow-black/25 backdrop-blur sm:p-6">
        <h2 className="text-xl font-bold text-slate-900">Route Stops</h2>

        <div className="mt-4 space-y-3">
          {trip.stops?.map((stop) => (
            <div
              key={stop.id}
              className="rounded-xl border border-slate-200 bg-slate-50/40 p-4"
            >
              <div className="font-bold tracking-wide text-slate-900">{stop.stop_type}</div>
              <div className="text-slate-800">{stop.location_name}</div>
              {stop.duration_minutes > 0 && (
                <div className="text-sm text-slate-500">
                  Duration: {stop.duration_minutes} min
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-6">
        <h2 className="text-xl font-bold text-slate-900">Daily ELD Logs</h2>

        {orderedDailyLogs.map((log, index) => (
          <EldLogSheet
            key={log.id}
            log={log}
            trip={trip}
            previousDayEndStatus={index > 0 ? getLogTerminalStatus(orderedDailyLogs[index - 1]) : null}
          />
        ))}
      </section>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-3 sm:p-4">
      <div className="text-sm text-slate-600">{label}</div>
      <div className="text-xl font-bold text-[#0A122A] sm:text-2xl">{value}</div>
    </div>
  );
}