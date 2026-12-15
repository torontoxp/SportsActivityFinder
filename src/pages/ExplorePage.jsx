import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import SportTile from "../components/SportTile";
import { fetchAllSchedules, fetchSports } from "../services/api";
import { getScheduleDistance } from "../data/centreCoordinates";
import { DAYS, DAY_NAMES, getTorontoNow, parseTime } from "../lib/explore";
import { compareUpcomingRows, filterCurrentAndUpcoming, filterDailySchedules, getWeekDates, isPastSlot } from "../lib/exploreView";
import "./ExplorePage.css";

const ExploreMap = lazy(() => import("../components/ExploreMap"));
const PAGE_SIZE = 24;
const CENTRE_PAGE_SIZE = 12;
const TIME_OPTIONS = [
  { value: "any", label: "Any time (all start times)" },
  { value: "morning", label: "Morning (starts before 12:00 PM)" },
  { value: "afternoon", label: "Afternoon (starts 12:00–3:59 PM)" },
  { value: "evening", label: "Evening (starts at or after 4:00 PM)" },
];

function PinIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>;
}

function parseSelectedAge(value) {
  if (!/^\d{1,3}$/.test(value || "")) return "";
  return Math.min(Number(value), 110);
}

function formatSlot(slot) {
  const [start, end] = slot.split("-");
  const compactTime = (value) => {
    const minutes = parseTime(value);
    if (minutes == null) return value?.trim() || "";
    const hour = Math.floor(minutes / 60);
    const minute = minutes % 60;
    return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, "0")}` : ""}${hour < 12 ? "am" : "pm"}`;
  };
  return start && end ? `${compactTime(start)} - ${compactTime(end)}` : slot;
}

function formatDistance(distanceKm) {
  return distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m away` : `${distanceKm.toFixed(1)} km away`;
}

function SlotList({ slots, selectedDateIso, now }) {
  return <span className="explore-slots">{slots.map((slot, index) => {
    const past = isPastSlot(slot, selectedDateIso, now);
    return <span key={`${slot}-${index}`} className={past ? "is-past" : undefined} title={past ? "This time slot has ended" : undefined}>{formatSlot(slot)}</span>;
  })}</span>;
}

function CentreName({ row }) {
  return row.website
    ? <a href={row.website} target="_blank" rel="noopener noreferrer">{row.name}</a>
    : <span>{row.name}</span>;
}

function CentreActions({ row }) {
  const phone = row.phone?.replace(/[^0-9+]/g, "");
  const destination = [row.address || row.name, "Toronto, ON, Canada"].join(", ");
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
  return (
    <div className="explore-centre-actions">
      <a className="explore-directions-button" href={directionsUrl} target="_blank" rel="noopener noreferrer" aria-label={`Get directions to ${row.name} in Google Maps`}><svg className="explore-directions-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 15h2v-3h3.5v2.5L17 11l-3.5-3.5V10H9q-.425 0-.712.288T8 11zm4 7q-.375 0-.737-.15t-.663-.45l-8-8q-.3-.3-.45-.663T2 12t.15-.737t.45-.663l8-8q.3-.3.663-.45T12 2t.738.15t.662.45l8 8q.3.3.45.663T22 12t-.15.738t-.45.662l-8 8q-.3.3-.663.45T12 22" /></svg><span className="explore-action-text">Directions</span></a>
      {phone && <a href={`tel:${phone}`} aria-label={`Call ${row.name} at ${row.phone}`}><span className="explore-action-icon" aria-hidden="true">📞</span><span className="explore-action-text">Call</span></a>}
    </div>
  );
}

function ProgramTags({ tags }) {
  return (tags || []).map((tag) => <span className="explore-program-tag" key={tag}>{tag}</span>);
}

function ActivityName({ row }) {
  return (
    <span className="explore-activity-line">
      <span className="explore-row-name">{row.sport}</span>
      {row.tags?.length > 0 && <span className="explore-activity-tags"><ProgramTags tags={row.tags} /></span>}
    </span>
  );
}

function SportScheduleRow({ row, userLocation, focused, selectedDateIso, now }) {
  const distance = userLocation ? getScheduleDistance(row, userLocation) : null;
  return (
    <tr className={`explore-schedule-row${focused ? " is-map-focused" : ""}`} data-centre-id={row.community_center_id}>
      <td className="explore-centre-cell" data-label="Community centre">
        <div className="explore-centre-name-line">
          <span className="explore-row-name"><CentreName row={row} /></span>
          {row.tags?.length > 0 && <span className="explore-sport-mobile-tags"><ProgramTags tags={row.tags} /></span>}
        </div>
        {row.tags?.length > 0 && <span className="explore-sport-desktop-activity"><ActivityName row={row} /></span>}
        <span className="explore-address">{row.address}{row.isFree && <span className="explore-free-badge">Free centre</span>}</span>
        {distance != null && <span className="explore-distance">📍 {formatDistance(distance)}</span>}
        <div className="explore-sport-mobile-meta"><span className="explore-age">{row.age_group || "All ages"}</span><SlotList slots={row.slots} selectedDateIso={selectedDateIso} now={now} /></div>
        <CentreActions row={row} />
      </td>
      <td data-label="Age group"><span className="explore-age">{row.age_group || "All ages"}</span></td>
      <td data-label="Time slots"><SlotList slots={row.slots} selectedDateIso={selectedDateIso} now={now} /></td>
    </tr>
  );
}

function CentreGroup({ group, userLocation, focused, selectedDateIso, now }) {
  const centre = group.rows[0];
  const distance = userLocation ? getScheduleDistance(centre, userLocation) : null;
  return (
    <section className={`explore-centre-group${focused ? " is-map-focused" : ""}`} data-centre-id={group.id} aria-labelledby={`centre-${group.id}`}>
      <div className="explore-centre-heading">
        <div className="explore-centre-heading-copy">
          <h3 id={`centre-${group.id}`}><CentreName row={centre} /></h3>
          <p>{centre.address}{centre.isFree && <span className="explore-free-badge">Free centre</span>}</p>
          {distance != null && <span className="explore-distance">📍 {formatDistance(distance)}</span>}
        </div>
        <CentreActions row={centre} />
      </div>
      <div className="explore-table-scroll">
        <table className="explore-table explore-centre-table" aria-label={`Schedules at ${group.name}`}>
          <tbody>{group.rows.map((row, index) => (
            <tr key={`${row.schedule_id || row.sport}-${index}`} className="explore-schedule-row">
              <td data-label="Sport"><ActivityName row={row} />{row.notes && <small className="explore-notes">{row.notes}</small>}</td>
              <td data-label="Age group"><span className="explore-age">{row.age_group || "All ages"}</span></td>
              <td data-label="Time slots"><SlotList slots={row.slots} selectedDateIso={selectedDateIso} now={now} /></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

export default function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [sportMetadata, setSportMetadata] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [listSearch, setListSearch] = useState("");
  const [selectedTags, setSelectedTags] = useState([]);
  const [userLocation, setUserLocation] = useState(null);
  const [isDistanceSortActive, setIsDistanceSortActive] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [isNowSortActive, setIsNowSortActive] = useState(false);
  const [focusedCentreId, setFocusedCentreId] = useState(searchParams.get("centre") || null);
  const [scrollRequest, setScrollRequest] = useState(0);
  const [now, setNow] = useState(getTorontoNow);
  const [areaBounds, setAreaBounds] = useState(null);
  const [canSearchArea, setCanSearchArea] = useState(false);
  const draftBoundsRef = useRef(null);
  const scrollTargetRef = useRef(null);

  const selectedSport = searchParams.get("sport") || "";
  const view = searchParams.get("view") === "centres" || (!selectedSport && searchParams.has("centre")) ? "centres" : "sports";
  const selectedDay = DAYS.includes(searchParams.get("day")) ? searchParams.get("day") : now.day;
  const selectedCost = searchParams.get("cost") === "free" ? "free" : "all";
  const selectedTime = TIME_OPTIONS.some(({ value }) => value === searchParams.get("time")) ? searchParams.get("time") : "any";
  const ageText = searchParams.get("age") || "";
  const selectedAge = parseSelectedAge(ageText);
  const weekDates = useMemo(() => getWeekDates(now), [now.day, now.year, now.month, now.date]);
  const selectedDate = weekDates.find(({ day }) => day === selectedDay);
  const dateLabel = selectedDate ? `${DAY_NAMES[selectedDay]}, ${selectedDate.month} ${selectedDate.date}` : DAY_NAMES[now.day];

  useEffect(() => {
    const timer = window.setInterval(() => setNow(getTorontoNow()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let live = true;
    fetchAllSchedules()
      .then((data) => {
        if (!live) return;
        if (!Array.isArray(data)) throw new Error("Unexpected schedule response");
        setRows(data);
        setError(false);
      })
      .catch(() => { if (live) setError(true); })
      .finally(() => { if (live) setLoading(false); });
    fetchSports().then((data) => { if (live) setSportMetadata(data.sports || []); }).catch(() => {});
    return () => { live = false; };
  }, [retry]);

  const dailySchedules = useMemo(() => {
    const filtered = filterDailySchedules(rows, {
      day: selectedDay, cost: selectedCost, time: selectedTime, age: selectedAge, areaBounds, sport: "",
    });
    return isNowSortActive ? filterCurrentAndUpcoming(filtered, now.minutes) : filtered;
  }, [rows, selectedDay, selectedCost, selectedTime, selectedAge, areaBounds, isNowSortActive, now.minutes]);
  const availableTags = useMemo(() => selectedSport
    ? [...new Set(rows.filter((row) => row.sport === selectedSport).flatMap((row) => row.tags || []))].sort()
    : [], [rows, selectedSport]);
  const matchingSchedules = useMemo(() => {
    const sportRows = view === "sports" && selectedSport
      ? dailySchedules.filter((row) => row.sport === selectedSport) : dailySchedules;
    const query = listSearch.trim().toLocaleLowerCase();
    return sportRows.filter((row) => {
      if (view === "sports" && selectedSport && selectedTags.length > 0 && !selectedTags.some((tag) => row.tags?.includes(tag))) return false;
      return !query || (view === "sports" && !selectedSport)
        || `${row.name} ${row.address} ${row.sport}`.toLocaleLowerCase().includes(query);
    });
  }, [dailySchedules, view, selectedSport, listSearch, selectedTags]);
  const sessionCount = matchingSchedules.reduce((count, row) => count + row.slots.length, 0);

  const sports = useMemo(() => {
    const grouped = new Map();
    dailySchedules.forEach((row) => {
      const current = grouped.get(row.sport) || new Set();
      current.add(row.community_center_id);
      grouped.set(row.sport, current);
    });
    const icons = new Map(sportMetadata.map(({ sport, icon }) => [sport, icon]));
    return [...grouped].map(([sport, centres]) => ({ sport, icon: icons.get(sport) || "🏅", centerCount: centres.size }))
      .sort((a, b) => a.sport.localeCompare(b.sport));
  }, [dailySchedules, sportMetadata]);

  const sportRows = useMemo(() => [...matchingSchedules].sort((a, b) => {
    if (isNowSortActive) {
      const timeDifference = compareUpcomingRows(a, b);
      if (timeDifference) return timeDifference;
    }
    if (isDistanceSortActive && userLocation) {
      const distanceDifference = (getScheduleDistance(a, userLocation) ?? Infinity) - (getScheduleDistance(b, userLocation) ?? Infinity);
      if (distanceDifference) return distanceDifference;
    }
    return a.name.localeCompare(b.name) || a.firstStart - b.firstStart || a.sport.localeCompare(b.sport);
  }), [matchingSchedules, isNowSortActive, isDistanceSortActive, userLocation]);
  const centreGroups = useMemo(() => {
    const grouped = new Map();
    matchingSchedules.forEach((row) => {
      const id = row.community_center_id;
      if (!grouped.has(id)) grouped.set(id, { id, name: row.name, rows: [], nowRow: row });
      const group = grouped.get(id);
      group.rows.push(row);
      if (isNowSortActive && compareUpcomingRows(row, group.nowRow) < 0) group.nowRow = row;
    });
    return [...grouped.values()].sort((a, b) => {
      if (isNowSortActive) {
        const timeDifference = compareUpcomingRows(a.nowRow, b.nowRow);
        if (timeDifference) return timeDifference;
      }
      if (isDistanceSortActive && userLocation) {
        const distanceDifference = (getScheduleDistance(a.rows[0], userLocation) ?? Infinity) - (getScheduleDistance(b.rows[0], userLocation) ?? Infinity);
        if (distanceDifference) return distanceDifference;
      }
      return a.name.localeCompare(b.name);
    }).map((group) => ({
      ...group,
      rows: group.rows.sort((a, b) => (isNowSortActive ? compareUpcomingRows(a, b) : 0)
        || a.sport.localeCompare(b.sport) || a.firstStart - b.firstStart),
    }));
  }, [matchingSchedules, isNowSortActive, isDistanceSortActive, userLocation]);
  const mapCentres = useMemo(() => centreGroups.flatMap((group) => {
    const centre = group.rows.find((row) => row.coordinates);
    return centre ? [{ id: group.id, name: group.name, ...centre.coordinates,
      count: group.rows.reduce((total, row) => total + row.slots.length, 0) }] : [];
  }), [centreGroups]);

  useEffect(() => {
    const id = scrollTargetRef.current;
    if (!id) return;
    const target = [...document.querySelectorAll(".explore-list-panel [data-centre-id]")]
      .find((element) => element.dataset.centreId === id);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      scrollTargetRef.current = null;
    }
  }, [scrollRequest, view, selectedSport, visibleCount, matchingSchedules]);

  function updateParams(changes) {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => {
      if (value === "" || value == null) next.delete(key);
      else next.set(key, String(value));
    });
    setSearchParams(next, { replace: true });
    setVisibleCount(PAGE_SIZE);
  }

  function clearFilters() {
    const base = view === "centres" ? { view: "centres" } : selectedSport ? { sport: selectedSport } : {};
    setSearchParams(base, { replace: true });
    setAreaBounds(null);
    setListSearch("");
    setSelectedTags([]);
    setVisibleCount(PAGE_SIZE);
    setFocusedCentreId(null);
    setIsNowSortActive(false);
  }

  function toggleTag(tag) {
    setSelectedTags((current) => current.includes(tag)
      ? current.filter((item) => item !== tag) : [...current, tag]);
    setVisibleCount(PAGE_SIZE);
  }

  function toggleDistanceSort() {
    if (locationLoading) return;
    if (isDistanceSortActive) {
      setIsDistanceSortActive(false);
      setLocationError("");
      setVisibleCount(PAGE_SIZE);
      return;
    }
    if (userLocation) {
      setIsNowSortActive(false);
      setIsDistanceSortActive(true);
      setLocationError("");
      setVisibleCount(PAGE_SIZE);
      return;
    }
    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported by your browser.");
      return;
    }
    if (!window.isSecureContext && !["localhost", "127.0.0.1"].includes(window.location.hostname)) {
      setLocationError("Location sorting requires a secure HTTPS connection.");
      return;
    }
    setLocationLoading(true);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserLocation({ lat: position.coords.latitude, lng: position.coords.longitude });
        setIsNowSortActive(false);
        setIsDistanceSortActive(true);
        setLocationLoading(false);
        setVisibleCount(PAGE_SIZE);
      },
      (error) => {
        setLocationLoading(false);
        setLocationError(error.code === error.PERMISSION_DENIED
          ? "Location access was denied. Enable it in your browser to sort by distance."
          : error.code === error.TIMEOUT
            ? "The location request timed out. Check Location Services and try again."
            : "We could not determine your location. Check your browser settings and try again.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  function toggleNowSort() {
    if (isNowSortActive) {
      setIsNowSortActive(false);
      return;
    }
    setIsDistanceSortActive(false);
    setIsNowSortActive(true);
    updateParams({ day: "", time: "" });
  }

  function selectMapCentre(id) {
    setFocusedCentreId(id);
    scrollTargetRef.current = id;
    setScrollRequest((request) => request + 1);
    if (view === "sports" && !selectedSport) {
      updateParams({ view: "centres", centre: "" });
      const index = centreGroups.findIndex((group) => group.id === id);
      setVisibleCount(Math.max(CENTRE_PAGE_SIZE, index + 1));
    } else if (view === "centres") {
      const index = centreGroups.findIndex((group) => group.id === id);
      setVisibleCount((count) => Math.max(count, index + 1));
    } else {
      const index = sportRows.findIndex((row) => row.community_center_id === id);
      setVisibleCount((count) => Math.max(count, index + 1));
    }
  }

  const hasOtherFilters = selectedDay !== now.day || selectedCost === "free" || selectedTime !== "any" || selectedAge !== "" || areaBounds || selectedTags.length > 0;
  const visibleSportsRows = sportRows.slice(0, visibleCount);
  const visibleCentreGroups = centreGroups.slice(0, visibleCount);
  const mapFitKey = `${selectedDay}|${selectedCost}|${selectedTime}|${selectedAge}|${view}|${selectedSport}|${selectedTags.join(",")}`;

  return (
    <main className="explore-page">
      <header className="explore-intro">
        <div className="container">
          <span className="explore-kicker">TORONTO COMMUNITY SPORTS</span>
          <h1>Find your next game.</h1>
          <p>Choose a day and browse activities by sport or community centre.</p>
        </div>
      </header>

      <section className="explore-controls container" aria-label="Explore filters">
        <div className="explore-filter-panel">
          <div className="explore-filter-heading">
            <div><span className="explore-section-label">WHEN</span><h2>Choose a day</h2></div>
            <span>Weekly schedule · Toronto time</span>
          </div>
          <div className="explore-days" role="group" aria-label="Choose one date">
            <span className="explore-days-label">Day(s)</span>
            {weekDates.map(({ day, date, month, isToday }) => (
              <span className="explore-day-item" key={day}>
                <span className="explore-day-name">{day[0] + day.slice(1).toLowerCase()}</span>
                <button type="button"
                  className={`${selectedDay === day ? "is-selected" : ""}${isToday ? " is-today" : ""}`}
                  onClick={() => { setIsNowSortActive(false); updateParams({ day: day === now.day ? "" : day }); }}
                  aria-pressed={selectedDay === day}
                  aria-label={`${DAY_NAMES[day]}, ${month} ${date}${isToday ? ", today" : ""}`}>
                  {date}
                </button>
              </span>
            ))}
          </div>
          <div className="explore-extra-filters">
            <div className="explore-cost-filter" role="group" aria-label="Filter by cost">
              <span className="explore-filter-label">Cost</span>
              <div className="explore-segmented">
                <button type="button" className={selectedCost === "all" ? "is-active" : ""} aria-pressed={selectedCost === "all"} onClick={() => updateParams({ cost: "" })}>All centres</button>
                <button type="button" className={selectedCost === "free" ? "is-active" : ""} aria-pressed={selectedCost === "free"} onClick={() => updateParams({ cost: "free" })}>Free centres</button>
              </div>
            </div>
            <label>Time of day
              <select value={selectedTime} onChange={(event) => { setIsNowSortActive(false); updateParams({ time: event.target.value === "any" ? "" : event.target.value }); }}>
                {TIME_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label>Participant age
              <input type="number" min="0" max="110" inputMode="numeric" placeholder="Any age" value={ageText}
                onChange={(event) => updateParams({ age: event.target.value })} />
            </label>
            {hasOtherFilters && <button type="button" className="explore-clear-filters" onClick={clearFilters}>Clear filters</button>}
          </div>
        </div>
      </section>

      <section className="explore-results container" aria-labelledby="explore-results-heading">
        <div className="explore-results-heading">
          <div>
            <span className="explore-section-label">EXPLORE · {dateLabel.toUpperCase()}</span>
            <h2 id="explore-results-heading">{view === "centres" ? "Browse by centre" : selectedSport || "Browse by sport"}</h2>
            {!loading && !error && <p>{sessionCount} {sessionCount === 1 ? "session" : "sessions"} at {centreGroups.length} {centreGroups.length === 1 ? "centre" : "centres"}</p>}
          </div>
          <div className="explore-results-switches">
            <div className="explore-mode-switch" role="group" aria-label="Browse results by">
              <button type="button" className={view === "sports" ? "is-active" : ""} aria-pressed={view === "sports"}
                onClick={() => { if (view !== "sports") { updateParams({ view: "", sport: "", centre: "" }); setListSearch(""); setSelectedTags([]); } }}>Sports</button>
              <button type="button" className={view === "centres" ? "is-active" : ""} aria-pressed={view === "centres"}
                onClick={() => { if (view !== "centres") { updateParams({ view: "centres", sport: "", centre: "" }); setListSearch(""); setSelectedTags([]); } }}>Centres</button>
            </div>
          </div>
        </div>
        <div className="explore-layout">
          <aside className="explore-map-panel" aria-label="Matching centres map">
            <div className="explore-map-topline"><span><PinIcon /> {mapCentres.length} centres on the map</span>{areaBounds && <button type="button" onClick={() => setAreaBounds(null)}>Clear area</button>}</div>
            <div className="explore-map-stage">
              <Suspense fallback={<div className="explore-map-loading" role="status">Loading map…</div>}>
                <ExploreMap centres={mapCentres} focusedCentreId={focusedCentreId} fitKey={mapFitKey}
                  onSelectCentre={selectMapCentre}
                  onClearSelection={() => { setFocusedCentreId(null); scrollTargetRef.current = null; }}
                  onBoundsChange={(bounds) => { draftBoundsRef.current = bounds; setCanSearchArea(true); }}
                  visible />
              </Suspense>
              <button type="button" className="explore-search-area-button" disabled={!canSearchArea}
                onClick={() => { if (draftBoundsRef.current) { setAreaBounds(draftBoundsRef.current); setCanSearchArea(false); setVisibleCount(PAGE_SIZE); } }}>Search this area</button>
            </div>
            <p className="explore-map-help">Map pins follow the selected date and filters. Select a pin to find its schedules.</p>
          </aside>
          <div className="explore-list-panel">
            {!loading && !error && (view === "centres" || selectedSport) && (
              <div className="explore-list-toolbar">
                <label className="explore-list-search">
                  <span className="sr-only">{view === "sports" ? "Search centre" : "Search schedules by sport or centre"}</span>
                  <span aria-hidden="true">⌕</span>
                  <input type="search" value={listSearch} placeholder={view === "sports" ? "Search centre" : "Search sport or centre"} onChange={(event) => { setListSearch(event.target.value); setVisibleCount(PAGE_SIZE); }} />
                </label>
                <button type="button" className={`explore-sort-button${isDistanceSortActive ? " is-active" : ""}${locationLoading ? " is-loading" : ""}`}
                  onClick={toggleDistanceSort} disabled={locationLoading} aria-pressed={isDistanceSortActive}
                  aria-label="Sort by distance" title="Sort community centres by distance from your location"><span aria-hidden="true">📍</span> {locationLoading ? "Locating…" : isDistanceSortActive ? "Closest" : "Sort"}</button>
                <button type="button" className={`explore-now-button${isNowSortActive ? " is-active" : ""}`}
                  onClick={toggleNowSort} aria-pressed={isNowSortActive}
                  aria-label="Show active and upcoming sessions, soonest first" title="Show active and upcoming sessions, soonest first">⏰ NOW</button>
              </div>
            )}
            {!loading && !error && view === "sports" && selectedSport && availableTags.length > 0 && (
              <div className="explore-program-options" role="group" aria-label="Filter by program options">
                <span>Program Options</span>
                {availableTags.map((tag) => <button type="button" key={tag}
                  className={selectedTags.includes(tag) ? "is-active" : ""} aria-pressed={selectedTags.includes(tag)}
                  onClick={() => toggleTag(tag)}>{tag}</button>)}
              </div>
            )}
            {locationError && <div className="explore-location-error" role="alert"><span aria-hidden="true">⚠️</span><span>{locationError}</span><button type="button" aria-label="Dismiss location message" onClick={() => setLocationError("")}>×</button></div>}
            {loading && <div className="explore-message" role="status">Loading this week’s schedules…</div>}
            {error && !loading && <div className="explore-message explore-message--error" role="alert"><h3>Schedules could not be loaded</h3><p>Please try again.</p><button type="button" onClick={() => { setLoading(true); setRetry((value) => value + 1); }}>Try again</button></div>}
            {!loading && !error && matchingSchedules.length === 0 && <div className="explore-message"><h3>{isNowSortActive ? "No active or upcoming sessions match" : "No sessions for these filters"}</h3><p>{isNowSortActive ? "Turn off Now or adjust the filters." : "Try another day or adjust the filters."}</p><button type="button" onClick={isNowSortActive ? () => setIsNowSortActive(false) : clearFilters}>{isNowSortActive ? "Show full schedule" : "Clear filters"}</button></div>}
            {!loading && !error && view === "sports" && !selectedSport && sports.length > 0 && (
              <div className="explore-sports-grid" role="list" aria-label="Available sports">
                {sports.map(({ sport, icon, centerCount }) => <div key={sport} role="listitem"><SportTile sport={sport} icon={icon} centerCount={centerCount}
                  onSelect={(name) => { updateParams({ sport: name, centre: "" }); setListSearch(""); setSelectedTags([]); setFocusedCentreId(null); }} /></div>)}
              </div>
            )}
            {!loading && !error && view === "sports" && selectedSport && <button type="button" className="explore-back-sports" onClick={() => { updateParams({ sport: "", centre: "" }); setListSearch(""); setSelectedTags([]); }}>← All sports</button>}
            {!loading && !error && view === "sports" && selectedSport && matchingSchedules.length > 0 && (
              <>
                <div className="explore-table-scroll explore-sport-table-scroll">
                  <table className="explore-table explore-sport-table" aria-label={`${selectedSport} schedules for ${dateLabel}`}>
                    <thead><tr><th scope="col">Community centre</th><th scope="col">Age group</th><th scope="col">Time slots</th></tr></thead>
                    <tbody>{visibleSportsRows.map((row, index) => <SportScheduleRow key={`${row.schedule_id || row.community_center_id}-${index}`} row={row} focused={row.community_center_id === focusedCentreId} selectedDateIso={selectedDate?.iso} now={now} userLocation={isDistanceSortActive ? userLocation : null} />)}</tbody>
                  </table>
                </div>
                {visibleCount < sportRows.length && <button type="button" className="explore-load-more" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>Show more schedules ({sportRows.length - visibleCount} remaining)</button>}
              </>
            )}
            {!loading && !error && view === "centres" && centreGroups.length > 0 && (
              <>
                {visibleCentreGroups.map((group) => <CentreGroup key={group.id} group={group} focused={group.id === focusedCentreId} selectedDateIso={selectedDate?.iso} now={now} userLocation={isDistanceSortActive ? userLocation : null} />)}
                {visibleCount < centreGroups.length && <button type="button" className="explore-load-more" onClick={() => setVisibleCount((count) => count + CENTRE_PAGE_SIZE)}>Show more centres ({centreGroups.length - visibleCount} remaining)</button>}
              </>
            )}
          </div>
        </div>
        <div className="explore-source-note"><span aria-hidden="true">ℹ️</span><div><strong>About this tool</strong><p>Schedules are updated weekly from the City of Toronto's community centre program listings. All times are local (Eastern Time). For registration details, visit the individual centre's website.</p></div></div>
      </section>
    </main>
  );
}
