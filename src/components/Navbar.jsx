import { Link } from "react-router-dom";
import "./Navbar.css";

export default function Navbar() {
  return (
    <nav className="navbar">
      <div className="navbar-inner container">
        <Link to="/" className="navbar-brand">
          <img src={`${import.meta.env.BASE_URL}TorontoXP_logo.png`} alt="TorontoXP Logo" className="navbar-logo" />
          <div className="navbar-brand-text">
            <span className="navbar-title">TorontoXP</span>
            <span className="navbar-tagline">Community Centre Activity Search</span>
          </div>
        </Link>

      </div>
    </nav>
  );
}
