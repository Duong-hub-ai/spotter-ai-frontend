import { Link } from "react-router-dom";

export default function PlannerLandingPage() {
  return (
    <section className="rounded-2xl border border-cyan-300/20 bg-white/90 p-4 shadow-xl shadow-black/20 backdrop-blur sm:p-6 md:h-[calc(100vh-170px)] md:overflow-hidden md:p-8">
      <div className="mx-auto flex h-full max-w-5xl flex-col">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl md:text-5xl">
          Plan Trips With ELD Automation
        </h1>
        <p className="mt-3 max-w-3xl text-sm text-slate-600 sm:text-base">
          Watch the quick product walkthrough, then open the planner to generate
          trip plans, route stops, map view, and ELD logs.
        </p>

        <div className="mx-auto mt-5 w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
          <div className="aspect-video md:aspect-[16/8]">
            <iframe
              className="h-full w-full border-0"
              src="https://www.youtube.com/embed/whxe41XYXS8?rel=0"
              title="Planner walkthrough video"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              scrolling="no"
              allowFullScreen
            />
          </div>
        </div>

        <div className="mt-5">
          <Link
            to="/planner"
            className="inline-flex w-full items-center justify-center rounded-xl bg-[#0A122A] px-5 py-3 text-sm font-semibold text-white shadow-md shadow-black/25 transition hover:bg-[#0d193a] sm:w-auto"
          >
            Open Planner
          </Link>
        </div>
      </div>
    </section>
  );
}
