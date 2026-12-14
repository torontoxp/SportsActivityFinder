import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useParams } from "react-router-dom";
import Navbar from "./components/Navbar";
import ScrollToTop from "./components/ScrollToTop";
import ExplorePage from "./pages/ExplorePage";
import { trackPWAInstall } from "./telemetry";
import "./App.css";

function LegacySportRedirect() {
  const { sportName } = useParams();
  return <Navigate to={`/?sport=${encodeURIComponent(sportName)}`} replace />;
}

export default function App() {
  useEffect(() => {
    const handleAppInstalled = () => {
      trackPWAInstall('browser_appinstalled');
    };

    window.addEventListener("appinstalled", handleAppInstalled);
    return () => window.removeEventListener("appinstalled", handleAppInstalled);
  }, []);

  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <div className="app">
        <Navbar />
        <Routes>
          <Route path="/" element={<ExplorePage />} />
          <Route path="/sport/:sportName" element={<LegacySportRedirect />} />
        </Routes>
        <ScrollToTop />
        <footer className="footer">
          <div className="footer-content container">
            <p>Developed by Venkat</p>
            <a href="https://airtable.com/appW9vIDM9i3EVdd8/pagVNjrWLhm3otiXr/form" target="_blank" rel="noopener noreferrer">Feedback</a>
            <p>© 2026 TorontoXP. Not affiliated with City of Toronto</p>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  );
}
