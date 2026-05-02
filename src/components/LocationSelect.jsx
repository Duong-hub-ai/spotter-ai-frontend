import { useEffect, useMemo, useState } from "react";
import { searchLocationSuggestions } from "../api/locationApi";

export default function LocationSelect({
  label,
  name,
  value,
  onChange,
  options = [],
}) {
  const listId = `${name}-options`;
  const [apiOptions, setApiOptions] = useState([]);

  const mergedOptions = useMemo(() => {
    const set = new Set([...apiOptions, ...(Array.isArray(options) ? options : [])]);
    return Array.from(set);
  }, [apiOptions, options]);

  useEffect(() => {
    const query = String(value || "").trim();
    if (query.length < 2) {
      setApiOptions([]);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const results = await searchLocationSuggestions(query, {
          signal: controller.signal,
        });
        setApiOptions(results);
      } catch (error) {
        // Ignore aborted requests.
        if (error?.name === "AbortError") return;
        setApiOptions([]);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value]);

  return (
    <label className="grid gap-2">
      <span className="font-medium text-slate-800">{label}</span>
      <input
        name={name}
        value={value}
        onChange={onChange}
        list={listId}
        autoComplete="off"
        className="rounded-xl border border-slate-300 px-4 py-3 text-slate-800 outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-400/30"
      />
      <datalist id={listId}>
        {mergedOptions.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
    </label>
  );
}
