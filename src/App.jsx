import { NavLink, Route, Routes } from "react-router-dom";
import SpotterChatbot from "./components/SpotterChatbot";
import PlannerLandingPage from "./pages/PlannerLandingPage";
import PlannerPage from "./pages/PlannerPage";
import TripDetailsPage from "./pages/TripDetailsPage";
import TripsPage from "./pages/TripsPage";

export default function App() {
  return (
    <div className="min-h-screen px-3 py-4 sm:px-4 md:p-8">
      <div className="mx-auto max-w-6xl">
        <nav className="mb-5 flex flex-col gap-3 rounded-2xl bg-[#0A122A] px-3 py-3 shadow-lg shadow-black/30 sm:mb-8 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="flex items-center">
            <img
              src="/spotter-logo.svg"
              alt="Spotter logo"
              className="h-7 w-auto sm:h-8"
            />
          </div>
          <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:items-center">
            <NavItem to="/">Home</NavItem>
            <NavItem to="/planner">Planner</NavItem>
            <NavItem to="/trips">Trips</NavItem>
          </div>
        </nav>

        <Routes>
          <Route path="/" element={<PlannerLandingPage />} />
          <Route path="/planner" element={<PlannerPage />} />
          <Route path="/trips" element={<TripsPage />} />
          <Route path="/trips/:tripId" element={<TripDetailsPage />} />
        </Routes>
      </div>
      <SpotterChatbot />
    </div>
  );
}

function NavItem({ to, children }) {
  return (
    <NavLink
      to={to}
      end={to === "/"}
      className={({ isActive }) =>
        `inline-flex justify-center rounded-lg px-3 py-2 text-xs font-semibold transition sm:px-4 sm:text-sm ${
          isActive
            ? "bg-white text-[#0A122A]"
            : "bg-transparent text-white/85 hover:bg-white/10 hover:text-white"
        }`
      }
    >
      {children}
    </NavLink>
  );
}