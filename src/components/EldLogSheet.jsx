import { useRef, useState } from "react";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

const STATUS_ROWS = ["OFF_DUTY", "SLEEPER", "DRIVING", "ON_DUTY"];

const STATUS_LABELS = {
  OFF_DUTY: "Off Duty",
  SLEEPER: "Sleeper Berth",
  DRIVING: "Driving",
  ON_DUTY: "On Duty (Not Driving)",
};

const STATUS_Y = {
  OFF_DUTY: 32,
  SLEEPER: 96,
  DRIVING: 160,
  ON_DUTY: 224,
};

const GRAPH_WIDTH = 2400;
const GRAPH_HEIGHT = 256;
const HOURS_IN_DAY = 24;
const QUARTERS_IN_DAY = 96;
const STATUS_ROW_HEIGHT = 64;
const STATUS_LABEL_COL_WIDTH = "w-40";
const TOTAL_COL_WIDTH = "w-32";

function getHourValue(dateString) {
  const raw = String(dateString || "");
  const match = raw.match(/T(\d{2}):(\d{2})/);
  if (match) {
    const hh = Number(match[1]);
    const mm = Number(match[2]);
    if (Number.isFinite(hh) && Number.isFinite(mm)) {
      return hh + mm / 60;
    }
  }

  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return 0;
  return date.getUTCHours() + date.getUTCMinutes() / 60;
}

function parseDateTimeParts(dateString) {
  const raw = String(dateString || "");
  const match = raw.match(/(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  if (!match) return null;
  return {
    date: match[1],
    hour: Number(match[2]),
    minute: Number(match[3]),
  };
}

function toGraphX(hour) {
  const clamped = Math.min(HOURS_IN_DAY, Math.max(0, hour));
  return (clamped / HOURS_IN_DAY) * GRAPH_WIDTH;
}

function formatDate(logDate) {
  const date = new Date(logDate);
  if (Number.isNaN(date.getTime())) return logDate;
  return date.toLocaleDateString();
}

function normalizeLocation(location) {
  return (location || "").replace(/\s+/g, " ").trim();
}

function isSpecificPlaceName(value) {
  const text = normalizeLocation(value);
  if (!text) return false;
  if (/,\s*[A-Z]{2}\b/.test(text)) return true;

  const genericPattern =
    /(location|pickup|dropoff|rest|break|fuel|start|origin|destination|check-?in|check-?out|en route|driving)/i;
  return !genericPattern.test(text);
}

function findFirstStopByType(stops, type) {
  const typedStops = stops.filter((stop) => (stop.stop_type || "").toUpperCase() === type);
  if (!typedStops.length) return null;

  const withSpecificName = typedStops.find((stop) => isSpecificPlaceName(stop.location_name));
  return withSpecificName || typedStops[0];
}

function pickFallbackStop(stops, usedStopIds) {
  const unusedStops = stops.filter((stop) => !usedStopIds.has(stop.id));
  if (!unusedStops.length) return null;

  const best =
    unusedStops.find((stop) => isSpecificPlaceName(stop.location_name)) || unusedStops[0];
  usedStopIds.add(best.id);
  return best.location_name;
}

function resolveLocationLabel(entry, stops, usedStopIds, previousSpecificLocation = null) {
  const raw = normalizeLocation(entry.location);
  if (isSpecificPlaceName(raw)) return raw;

  // For status change into driving, location should usually be where the driver started driving.
  if (entry.status === "DRIVING" && previousSpecificLocation) {
    return previousSpecificLocation;
  }

  const lower = raw.toLowerCase();
  const matchByType = (type) => {
    const stop = findFirstStopByType(stops, type);
    if (!stop) return null;
    usedStopIds.add(stop.id);
    const label = normalizeLocation(stop.location_name);
    return isSpecificPlaceName(label) ? label : null;
  };

  if (lower.includes("pickup")) {
    return (
      matchByType("PICKUP") ||
      previousSpecificLocation ||
      pickFallbackStop(stops, usedStopIds)
    );
  }
  if (lower.includes("dropoff")) {
    return (
      matchByType("DROPOFF") ||
      previousSpecificLocation ||
      pickFallbackStop(stops, usedStopIds)
    );
  }
  if (lower.includes("rest") || lower.includes("break")) {
    return (
      matchByType("REST") ||
      matchByType("BREAK") ||
      previousSpecificLocation ||
      pickFallbackStop(stops, usedStopIds)
    );
  }
  if (lower.includes("fuel")) {
    return matchByType("FUEL") || previousSpecificLocation || pickFallbackStop(stops, usedStopIds);
  }
  if (lower.includes("start") || lower.includes("origin") || lower.includes("current")) {
    return (
      matchByType("START") ||
      previousSpecificLocation ||
      pickFallbackStop(stops, usedStopIds)
    );
  }

  return previousSpecificLocation || pickFallbackStop(stops, usedStopIds) || raw || "Location";
}

function buildCompletedDayEntries(entries, previousDayEndStatus = null, logDate = null) {
  const normalized = [...entries]
    .map((entry) => {
      const startParts = parseDateTimeParts(entry.start_time);
      const endParts = parseDateTimeParts(entry.end_time);

      let startHour = Math.max(0, Math.min(HOURS_IN_DAY, getHourValue(entry.start_time)));
      let endHour = Math.max(0, Math.min(HOURS_IN_DAY, getHourValue(entry.end_time)));

      // Use log-day aware bounds so cross-midnight segments render correctly:
      // if an entry ends on the next day at 00:00, its day-1 segment should end at 24.
      if (logDate && startParts && endParts) {
        if (startParts.date < logDate) {
          startHour = 0;
        } else {
          startHour = Math.max(0, Math.min(HOURS_IN_DAY, startParts.hour + startParts.minute / 60));
        }

        if (endParts.date > logDate) {
          endHour = HOURS_IN_DAY;
        } else {
          endHour = Math.max(0, Math.min(HOURS_IN_DAY, endParts.hour + endParts.minute / 60));
        }
      } else if (endHour <= startHour && endParts && startParts && endParts.date > startParts.date) {
        endHour = HOURS_IN_DAY;
      }

      return {
        ...entry,
        _startHour: startHour,
        _endHour: endHour,
      };
    })
    .filter((entry) => entry._endHour > entry._startHour)
    .sort((a, b) => a._startHour - b._startHour);

  if (!normalized.length) {
    return [
      {
        id: "auto-off-duty-full-day",
        status: previousDayEndStatus || "OFF_DUTY",
        _startHour: 0,
        _endHour: HOURS_IN_DAY,
      },
    ];
  }

  const completed = [];
  let cursor = 0;
  let carryStatus = previousDayEndStatus || "OFF_DUTY";

  normalized.forEach((entry, index) => {
    if (entry._startHour > cursor) {
      completed.push({
        id: `auto-off-duty-gap-${index}`,
        status: carryStatus,
        _startHour: cursor,
        _endHour: entry._startHour,
      });
    }

    completed.push(entry);
    cursor = Math.max(cursor, entry._endHour);
    carryStatus = entry.status || carryStatus;
  });

  if (cursor < HOURS_IN_DAY) {
    completed.push({
      id: "auto-off-duty-tail",
      status: carryStatus,
      _startHour: cursor,
      _endHour: HOURS_IN_DAY,
    });
  }

  return completed;
}

function buildPathPoints(entries) {
  if (!entries.length) return [];

  const points = [];
  let previous = null;

  entries.forEach((entry) => {
    const rowY = STATUS_Y[entry.status];
    if (!rowY) return;

    const startX = toGraphX(entry._startHour);
    const endX = toGraphX(entry._endHour);

    if (!previous) {
      points.push({ x: startX, y: rowY });
    } else {
      if (startX > previous.x) {
        points.push({ x: startX, y: previous.y });
      }
      if (rowY !== previous.y) {
        points.push({ x: startX, y: rowY });
      }
    }

    points.push({ x: endX, y: rowY });
    previous = { x: endX, y: rowY, status: entry.status };
  });

  return points;
}

function buildLocationMarks(entries, stops = []) {
  const sorted = [...entries].sort(
    (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
  );

  const orderedStops = [...stops].sort((a, b) => (a.order ?? a.id ?? 0) - (b.order ?? b.id ?? 0));
  const usedStopIds = new Set();
  const marks = [];
  let previousStatus = sorted[0]?.status || null;
  let previousSpecificLocation = isSpecificPlaceName(sorted[0]?.location)
    ? normalizeLocation(sorted[0]?.location)
    : null;

  sorted.forEach((entry, index) => {
    if (index === 0) return;

    const raw = normalizeLocation(entry.location);
    if (isSpecificPlaceName(raw)) {
      previousSpecificLocation = raw;
    }

    // Only mark remarks when switching into driving or out of driving.
    if (entry.status === previousStatus) return;
    const drivingTransition =
      entry.status === "DRIVING" || previousStatus === "DRIVING";
    if (!drivingTransition) {
      previousStatus = entry.status;
      return;
    }

    const label = resolveLocationLabel(
      entry,
      orderedStops,
      usedStopIds,
      previousSpecificLocation
    );
    if (!label) return;

    const x = toGraphX(getHourValue(entry.start_time));
    const key = `${Math.round(x)}-${label}`;
    if (marks.some((mark) => mark.key === key)) return;

    marks.push({
      key,
      x,
      label,
    });

    previousStatus = entry.status;
    if (isSpecificPlaceName(label)) {
      previousSpecificLocation = label;
    }
  });

  return marks;
}

function resolveVehicleNumber(log, trip) {
  if (trip?.vehicle_number) return trip.vehicle_number;
  if (log?.vehicle_number) return log.vehicle_number;
  if (trip?.id) return `Unit-${trip.id}`;
  if (log?.trip) return `Unit-${log.trip}`;
  return "N/A";
}

function hourLabel(hour) {
  if (hour === 0) return "Midnight";
  if (hour === 12) return "Noon";
  return String(hour);
}

function buildRulerTicks(rowCount, rowHeight) {
  const ticks = [];
  for (let row = 0; row < rowCount; row += 1) {
    const yTop = row * rowHeight;
    for (let quarter = 0; quarter <= QUARTERS_IN_DAY; quarter += 1) {
      const x = (quarter / QUARTERS_IN_DAY) * GRAPH_WIDTH;
      const mod = quarter % 4;
      const length = mod === 0 ? 18 : mod === 2 ? 12 : 8;
      ticks.push({ x, y1: yTop, y2: yTop + length });
    }
  }
  return ticks;
}

export default function EldLogSheet({ log, trip, previousDayEndStatus = null }) {
  const sheetRef = useRef(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const entries = Array.isArray(log.entries) ? log.entries : [];
  const completedEntries = buildCompletedDayEntries(entries, previousDayEndStatus, log?.log_date || null);
  const pathPoints = buildPathPoints(completedEntries);
  const pathString = pathPoints.map((point) => `${point.x},${point.y}`).join(" ");
  const locationMarks = buildLocationMarks(entries, trip?.stops || []);
  const vehicleNumber = resolveVehicleNumber(log, trip);
  const totalHours =
    Number(log.total_off_duty_hours || 0) +
    Number(log.total_sleeper_hours || 0) +
    Number(log.total_driving_hours || 0) +
    Number(log.total_on_duty_hours || 0);
  const graphRulerTicks = buildRulerTicks(4, STATUS_ROW_HEIGHT);
  const remarksRulerTicks = buildRulerTicks(1, 86);

  async function handleDownloadPdf() {
    if (!sheetRef.current || downloadingPdf) return;
    setDownloadingPdf(true);

    try {
      const canvas = await html2canvas(sheetRef.current, {
        backgroundColor: "#ffffff",
        scale: 2,
        useCORS: true,
      });

      const pdf = new jsPDF("p", "pt", "a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 24;
      const maxWidth = pageWidth - margin * 2;
      const imageWidth = maxWidth;
      const imageHeight = (canvas.height * imageWidth) / canvas.width;

      let remainingHeight = imageHeight;
      let sourceY = 0;
      const sliceHeightPx = (canvas.width * (pageHeight - margin * 2)) / imageWidth;

      while (remainingHeight > 0) {
        const pageCanvas = document.createElement("canvas");
        pageCanvas.width = canvas.width;
        pageCanvas.height = Math.min(sliceHeightPx, canvas.height - sourceY);

        const pageContext = pageCanvas.getContext("2d");
        if (!pageContext) {
          throw new Error("Could not prepare canvas context for PDF export.");
        }
        pageContext.drawImage(
          canvas,
          0,
          sourceY,
          canvas.width,
          pageCanvas.height,
          0,
          0,
          canvas.width,
          pageCanvas.height
        );

        const pageImage = pageCanvas.toDataURL("image/png");
        const pageImageHeight = (pageCanvas.height * imageWidth) / canvas.width;

        if (sourceY > 0) {
          pdf.addPage();
        }

        pdf.addImage(pageImage, "PNG", margin, margin, imageWidth, pageImageHeight);
        sourceY += pageCanvas.height;
        remainingHeight -= pageImageHeight;
      }

      const fileDate = String(log?.log_date || "daily-log");
      pdf.save(`daily-log-${fileDate}.pdf`);
    } finally {
      setDownloadingPdf(false);
    }
  }

  return (
    <div
      ref={sheetRef}
      className="rounded-2xl border border-slate-400 bg-white p-3 text-slate-900 shadow-lg sm:p-4 md:p-6"
    >
      <div className="text-center">
        <div className="mb-2 flex justify-center sm:justify-end">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 sm:w-auto"
          >
            {downloadingPdf ? "Preparing PDF..." : "Download PDF"}
          </button>
        </div>
        <h3 className="text-lg font-extrabold tracking-tight text-[#0A122A] sm:text-[22px]">
          DRIVER'S DAILY LOG
        </h3>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          (One Calendar Day - 24 Hours)
        </p>
      </div>

      <div className="mt-3 grid gap-2 border border-slate-400 p-2 md:grid-cols-3">
        <LogField label="Date" value={formatDate(log.log_date)} />
        <LogField label="Total Miles Driving Today" value={log.total_miles} />
        <LogField label="Vehicle Numbers" value={vehicleNumber} />
      </div>

      <div className="mt-2 grid gap-2 border border-slate-400 p-2 md:grid-cols-2">
        <LogField label="Name of Carrier or Carriers" value="John Doe's Transportation" />
        <LogField label="Driver's Signature in Full" value="John E. Doe" />
      </div>

      <div className="mt-2 grid gap-2 border border-slate-400 p-2 md:grid-cols-2">
        <LogField label="Main Office Address" value="Washington, D.C." />
        <LogField label="Name of Co-driver" value="-" />
      </div>

      <section className="mt-3 border border-slate-400 p-2">
        <div className="mb-1 flex items-end justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">24-Hour Duty Status</h4>
          <div className="text-right text-[11px] font-bold text-slate-700">
            Total Hours
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[1050px]">
            <div className="flex items-end">
              <div className={STATUS_LABEL_COL_WIDTH} />
              <div
                className="grid flex-1 text-center text-[10px] font-semibold text-slate-600"
                style={{ gridTemplateColumns: "repeat(25, minmax(0, 1fr))" }}
              >
                {Array.from({ length: 25 }).map((_, i) => (
                  <div key={i}>{hourLabel(i)}</div>
                ))}
              </div>
              <div className={TOTAL_COL_WIDTH} />
            </div>

            <div className="mt-1 flex">
              <div className={`${STATUS_LABEL_COL_WIDTH} border border-r-0 border-slate-400`}>
                {STATUS_ROWS.map((status) => (
                  <div
                    key={status}
                    className="flex h-[64px] items-center border-b border-slate-300 bg-slate-50 px-2 text-xs font-semibold"
                  >
                    {STATUS_LABELS[status]}
                  </div>
                ))}
              </div>

              <div className="relative h-[256px] flex-1 border border-slate-400 bg-white">
                <div className="absolute inset-0 grid grid-cols-24">
                  {Array.from({ length: 24 }).map((_, i) => (
                    <div key={i} className="border-r border-slate-300" />
                  ))}
                </div>
                <div className="absolute inset-0 grid grid-rows-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="border-b border-slate-300" />
                  ))}
                </div>

                <svg
                  viewBox={`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}
                  className="absolute inset-0 h-full w-full"
                  preserveAspectRatio="none"
                >
                  {graphRulerTicks.map((tick, index) => (
                    <line
                      key={`tick-${index}`}
                      x1={tick.x}
                      y1={tick.y1}
                      x2={tick.x}
                      y2={tick.y2}
                      stroke="#111827"
                      strokeWidth="1"
                      opacity="0.8"
                    />
                  ))}
                  {pathString && (
                    <polyline
                      points={pathString}
                      fill="none"
                      stroke="#0284C7"
                      strokeWidth="9"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </svg>
              </div>

              <div className={`${TOTAL_COL_WIDTH} border border-l-0 border-slate-400 bg-slate-50 text-right`}>
                <TotalCell value={log.total_off_duty_hours} />
                <TotalCell value={log.total_sleeper_hours} />
                <TotalCell value={log.total_driving_hours} />
                <TotalCell value={log.total_on_duty_hours} />
              </div>
            </div>

            <div className="mt-2 flex">
              <div className={`${STATUS_LABEL_COL_WIDTH} border border-r-0 border-slate-400 bg-slate-50 px-2 py-2 text-xs font-bold uppercase text-slate-700`}>
                Remarks
              </div>
              <div className="relative h-[86px] flex-1 border border-slate-400 bg-white">
                <div className="absolute inset-0 grid grid-cols-24">
                  {Array.from({ length: 24 }).map((_, i) => (
                    <div key={i} className="border-r border-slate-300" />
                  ))}
                </div>
                <svg
                  viewBox={`0 0 ${GRAPH_WIDTH} 86`}
                  className="absolute inset-0 h-full w-full"
                  preserveAspectRatio="none"
                >
                  {remarksRulerTicks.map((tick, index) => (
                    <line
                      key={`remarks-tick-${index}`}
                      x1={tick.x}
                      y1={tick.y1}
                      x2={tick.x}
                      y2={tick.y2}
                      stroke="#111827"
                      strokeWidth="1"
                      opacity="0.8"
                    />
                  ))}
                </svg>
                {locationMarks.map((mark) => (
                  <div
                    key={mark.key}
                    className="absolute top-0 h-full"
                    style={{ left: `${(mark.x / GRAPH_WIDTH) * 100}%` }}
                  >
                    <div className="h-7 w-[2px] bg-sky-600" />
                    <div className="mt-1 -translate-x-2 rotate-[60deg] whitespace-nowrap text-[11px] font-semibold text-slate-700">
                      {mark.label}
                    </div>
                  </div>
                ))}
              </div>
              <div className={`${TOTAL_COL_WIDTH} border border-l-0 border-slate-400 bg-slate-50 px-3 py-2 text-right text-3xl font-extrabold italic text-[#0A122A]`}>
                ={totalHours}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-2 border border-slate-400 p-2">
        <div className="max-w-full sm:max-w-[260px]">
          <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
            Pro or Shipping No.
          </div>
          <div className="mt-1 border-b border-slate-500 pb-0.5 text-[20px] font-bold italic leading-none text-[#111827]">
            {`Trip-${log.trip || "N/A"}`}
          </div>
        </div>
      </div>

      <div className="mt-3 border border-slate-400">
        <div className="bg-[#0A2258] px-3 py-1.5 text-sm font-bold uppercase tracking-wide text-white">
          Hours of Service Resources
        </div>
        <div className="bg-white px-3 py-2 text-sm text-slate-700">
          <details>
            <summary className="cursor-pointer font-semibold text-[#0A2258]">
              Remarks Instructions (FMCSA)
            </summary>
            <div className="mt-2 space-y-2 text-sm leading-relaxed">
              <p>
                Each time you change your duty status, write the city, town, or village and State
                abbreviation in the Remarks section.
              </p>
              <p>If the status change occurs outside a city/town/village, record one of these:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  Highway number + nearest milepost, then nearest city/town/village and State
                  abbreviation.
                </li>
                <li>
                  Highway number + service plaza name, then nearest city/town/village and State
                  abbreviation.
                </li>
                <li>
                  Two nearest intersecting roadways, then nearest city/town/village and State
                  abbreviation.
                </li>
              </ul>
              <p>
                You may also include shipping information, notes about adverse driving conditions,
                or when crossing a State line.
              </p>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}

function LogField({ label, value }) {
  return (
    <div className="border border-slate-300 px-2 py-1">
      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 border-b border-slate-500 pb-0.5 text-base font-bold italic leading-none text-[#111827] sm:text-[20px]">
        {value}
      </div>
    </div>
  );
}

function TotalCell({ value }) {
  return (
    <div className="flex h-[64px] items-center justify-end overflow-visible border-b border-slate-300 px-2 text-2xl font-extrabold italic leading-none tracking-tight text-[#0A122A] [font-variant-numeric:tabular-nums] sm:px-3 sm:text-[30px]">
      {value}
    </div>
  );
}