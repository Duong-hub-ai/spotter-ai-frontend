import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { deleteTrip, getTrips } from "../api/tripsApi";

const PAGE_SIZE = 8;

export default function TripsPage() {
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState(null);
  const [batchDeleting, setBatchDeleting] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedTripIds, setSelectedTripIds] = useState([]);

  const totalPages = Math.max(1, Math.ceil(trips.length / PAGE_SIZE));
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pageTrips = trips.slice(pageStart, pageStart + PAGE_SIZE);
  const fillerRowCount = trips.length > 0 ? Math.max(0, PAGE_SIZE - pageTrips.length) : 0;
  const pageTripIds = pageTrips.map((trip) => trip.id);
  const selectedOnPageCount = pageTripIds.filter((id) => selectedTripIds.includes(id)).length;
  const allSelectedOnPage = pageTripIds.length > 0 && selectedOnPageCount === pageTripIds.length;
  const hasSelection = selectedTripIds.length > 0;

  const loadTrips = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getTrips();
      setTrips(Array.isArray(data) ? data : []);
      setCurrentPage(1);
      setSelectedTripIds([]);
    } catch {
      setError("Failed to load trips.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTrips();
  }, [loadTrips]);

  async function handleDelete(trip) {
    const confirmed = window.confirm(
      `Delete trip #${trip.id}?\n${trip.current_location} -> ${trip.dropoff_location}`
    );
    if (!confirmed) return;

    setDeletingId(trip.id);
    setError("");
    try {
      await deleteTrip(trip.id);
      setTrips((prevTrips) => {
        const updated = prevTrips.filter((item) => item.id !== trip.id);
        const updatedPages = Math.max(1, Math.ceil(updated.length / PAGE_SIZE));
        setCurrentPage((prevPage) => Math.min(prevPage, updatedPages));
        return updated;
      });
      setSelectedTripIds((prev) => prev.filter((id) => id !== trip.id));
    } catch {
      setError("Failed to delete trip.");
    } finally {
      setDeletingId(null);
    }
  }

  function toggleTripSelection(tripId) {
    setSelectedTripIds((prev) =>
      prev.includes(tripId) ? prev.filter((id) => id !== tripId) : [...prev, tripId]
    );
  }

  function toggleSelectAllOnPage() {
    if (!pageTripIds.length) return;

    setSelectedTripIds((prev) => {
      if (allSelectedOnPage) {
        return prev.filter((id) => !pageTripIds.includes(id));
      }

      const merged = new Set([...prev, ...pageTripIds]);
      return Array.from(merged);
    });
  }

  async function handleBatchDelete() {
    if (!hasSelection || batchDeleting) return;

    const confirmed = window.confirm(
      `Delete ${selectedTripIds.length} selected trip(s)? This cannot be undone.`
    );
    if (!confirmed) return;

    setBatchDeleting(true);
    setError("");

    const results = await Promise.allSettled(selectedTripIds.map((tripId) => deleteTrip(tripId)));
    const failedCount = results.filter((result) => result.status === "rejected").length;
    const succeededIds = selectedTripIds.filter((_, index) => results[index].status === "fulfilled");

    if (succeededIds.length) {
      setTrips((prevTrips) => {
        const updated = prevTrips.filter((trip) => !succeededIds.includes(trip.id));
        const updatedPages = Math.max(1, Math.ceil(updated.length / PAGE_SIZE));
        setCurrentPage((prevPage) => Math.min(prevPage, updatedPages));
        return updated;
      });
    }

    setSelectedTripIds((prev) => prev.filter((id) => !succeededIds.includes(id)));

    if (failedCount > 0) {
      setError(`Failed to delete ${failedCount} trip(s).`);
    }

    setBatchDeleting(false);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl md:text-4xl">
            Trips
          </h1>
          <p className="mt-2 text-sm text-white/85 sm:text-base">
            View all generated trips and remove records.
          </p>
        </div>
        <button
          onClick={loadTrips}
          disabled={loading || batchDeleting}
          className="rounded-xl border border-cyan-300/40 bg-cyan-100 px-4 py-2 text-sm font-semibold text-[#0A122A] transition hover:bg-cyan-200 disabled:opacity-60"
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white/90 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm font-medium text-slate-700">
          {hasSelection ? `${selectedTripIds.length} selected` : "Select trips for batch remove"}
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
          <button
            onClick={toggleSelectAllOnPage}
            disabled={!pageTripIds.length || batchDeleting}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"
          >
            {allSelectedOnPage ? "Unselect Page" : "Select Page"}
          </button>
          <button
            onClick={handleBatchDelete}
            disabled={!hasSelection || batchDeleting}
            className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
          >
            {batchDeleting ? "Removing..." : "Remove Selected"}
          </button>
        </div>
      </div>

      {error && <p className="mt-4 text-red-600">{error}</p>}

      <section className="mt-6 rounded-2xl border border-cyan-300/20 bg-white/90 text-slate-800 shadow-xl shadow-black/25 backdrop-blur">
        <div className="space-y-3 p-3 md:hidden">
          {!loading && trips.length === 0 && (
            <p className="rounded-xl border border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-600">
              No trips found.
            </p>
          )}

          {pageTrips.map((trip) => (
            <article key={trip.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-900">Trip #{trip.id}</div>
                  <div className="mt-1 text-xs text-slate-500">
                    {trip.created_at ? new Date(trip.created_at).toLocaleString() : "-"}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={selectedTripIds.includes(trip.id)}
                  onChange={() => toggleTripSelection(trip.id)}
                  disabled={batchDeleting}
                  className="mt-1 h-4 w-4 accent-[#0A122A]"
                  aria-label={`Select trip ${trip.id}`}
                />
              </div>

              <div className="space-y-2 text-sm text-slate-700">
                <div>
                  <span className="font-semibold text-slate-900">Current:</span> {trip.current_location}
                </div>
                <div>
                  <span className="font-semibold text-slate-900">Pickup:</span> {trip.pickup_location}
                </div>
                <div>
                  <span className="font-semibold text-slate-900">Dropoff:</span> {trip.dropoff_location}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  <span>
                    <span className="font-semibold text-slate-900">Distance:</span>{" "}
                    {trip.total_distance_miles ?? "-"}
                  </span>
                  <span>
                    <span className="font-semibold text-slate-900">Drive Hrs:</span>{" "}
                    {trip.estimated_drive_hours ?? "-"}
                  </span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <Link
                  to={`/trips/${trip.id}`}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  View
                </Link>
                <button
                  onClick={() => handleDelete(trip)}
                  disabled={deletingId === trip.id || batchDeleting}
                  className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
                >
                  {deletingId === trip.id ? "Deleting..." : "Delete"}
                </button>
              </div>
            </article>
          ))}
        </div>

        <div className="hidden overflow-hidden rounded-2xl md:block">
          <div className="overflow-x-auto">
            <table className="min-w-full table-fixed bg-white/60 text-sm text-slate-800">
            <colgroup>
              <col className="w-[60px]" />
              <col className="w-[80px]" />
              <col className="w-[190px]" />
              <col className="w-[190px]" />
              <col className="w-[190px]" />
              <col className="w-[110px]" />
              <col className="w-[110px]" />
              <col className="w-[200px]" />
              <col className="w-[190px]" />
            </colgroup>
            <thead className="bg-cyan-50 text-left text-slate-700">
              <tr>
                <th className="px-4 py-3 font-semibold">
                  <input
                    type="checkbox"
                    checked={allSelectedOnPage}
                    onChange={toggleSelectAllOnPage}
                    disabled={!pageTripIds.length || batchDeleting}
                    className="h-4 w-4 accent-[#0A122A]"
                    aria-label="Select all trips on current page"
                  />
                </th>
                <th className="px-4 py-3 font-semibold">ID</th>
                <th className="px-4 py-3 font-semibold">Current</th>
                <th className="px-4 py-3 font-semibold">Pickup</th>
                <th className="px-4 py-3 font-semibold">Dropoff</th>
                <th className="px-4 py-3 font-semibold">Distance</th>
                <th className="px-4 py-3 font-semibold">Drive Hrs</th>
                <th className="px-4 py-3 font-semibold">Created</th>
                <th className="px-4 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="bg-white/55 text-slate-800">
              {!loading && trips.length === 0 && (
                <tr>
                  <td className="px-4 py-8 text-center text-slate-600" colSpan={9}>
                    No trips found.
                  </td>
                </tr>
              )}

              {pageTrips.map((trip) => (
                <tr
                  key={trip.id}
                  className="border-t border-slate-200 bg-white/70 hover:bg-cyan-50/50"
                >
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedTripIds.includes(trip.id)}
                      onChange={() => toggleTripSelection(trip.id)}
                      disabled={batchDeleting}
                      className="h-4 w-4 accent-[#0A122A]"
                      aria-label={`Select trip ${trip.id}`}
                    />
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">#{trip.id}</td>
                  <td className="truncate px-4 py-3" title={trip.current_location}>
                    {trip.current_location}
                  </td>
                  <td className="truncate px-4 py-3" title={trip.pickup_location}>
                    {trip.pickup_location}
                  </td>
                  <td className="truncate px-4 py-3" title={trip.dropoff_location}>
                    {trip.dropoff_location}
                  </td>
                  <td className="px-4 py-3">{trip.total_distance_miles ?? "-"}</td>
                  <td className="px-4 py-3">{trip.estimated_drive_hours ?? "-"}</td>
                  <td
                    className="truncate px-4 py-3"
                    title={trip.created_at ? new Date(trip.created_at).toLocaleString() : "-"}
                  >
                    {trip.created_at ? new Date(trip.created_at).toLocaleString() : "-"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/trips/${trip.id}`}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                      >
                        View
                      </Link>
                      <button
                        onClick={() => handleDelete(trip)}
                        disabled={deletingId === trip.id || batchDeleting}
                        className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
                      >
                        {deletingId === trip.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {Array.from({ length: fillerRowCount }).map((_, index) => (
                <tr key={`filler-${index}`} className="border-t border-slate-100 bg-white/70">
                  <td colSpan={9} className="h-[53px] px-4 py-3">
                    &nbsp;
                  </td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        </div>
      </section>

      {trips.length > PAGE_SIZE && (
        <div className="mt-3 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm sm:flex-row sm:items-center sm:justify-end">
          <div className="sm:mr-auto">
            Showing {pageStart + 1}-{Math.min(pageStart + PAGE_SIZE, trips.length)} of{" "}
            {trips.length} trips
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              disabled={currentPage === 1}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-50"
            >
              Prev
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNumber) => (
              <button
                key={pageNumber}
                onClick={() => setCurrentPage(pageNumber)}
                className={`rounded-lg px-3 py-1.5 font-semibold ${
                  pageNumber === currentPage
                    ? "bg-[#0A122A] text-white"
                    : "border border-slate-300 bg-white text-slate-700"
                }`}
              >
                {pageNumber}
              </button>
            ))}

            <button
              onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
              disabled={currentPage === totalPages}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
