import { CENTRE_COORDINATES } from "../data/centreCoordinates.js";

export const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
export const DAY_NAMES = {
  MON: "Monday", TUE: "Tuesday", WED: "Wednesday", THU: "Thursday",
  FRI: "Friday", SAT: "Saturday", SUN: "Sunday",
};

export function getTorontoNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
  const weekday = new Date(Date.UTC(values.year, values.month - 1, values.day)).getUTCDay();
  return {
    day: DAYS[(weekday + 6) % 7],
    year: values.year,
    month: values.month,
    date: values.day,
    minutes: values.hour * 60 + values.minute,
  };
}

export function parseTime(value) {
  const match = String(value || "").trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
  if (!match) return null;
  let hour = Number(match[1]) % 12;
  if (match[3].toLowerCase() === "pm") hour += 12;
  return hour * 60 + Number(match[2] || 0);
}

export function formatTime(minutes) {
  if (minutes == null) return "";
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, "0")}` : ""} ${hour < 12 ? "AM" : "PM"}`;
}

export function getCentreCoordinates(row) {
  const fallback = CENTRE_COORDINATES[row.community_center_id];
  const lat = Number(row.lat ?? fallback?.lat);
  const lng = Number(row.lng ?? fallback?.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

export function expandSchedules(rows) {
  return rows.flatMap((row) => (row.slots || []).map((slot, index) => {
    const [start, end] = slot.split("-");
    const startMinutes = parseTime(start);
    const endMinutes = parseTime(end);
    return {
      ...row,
      id: `${row.sport}:${row.schedule_id || row.community_center_id}:${slot}:${index}`,
      slot,
      startMinutes,
      endMinutes,
      coordinates: getCentreCoordinates(row),
    };
  }));
}

export function includesAge(ageGroup, age) {
  if (age === "") return true;
  const text = String(ageGroup || "").trim();
  const range = text.match(/^(\d+)\s*-\s*(\d+)$/);
  if (range) return Number(range[1]) <= age && age <= Number(range[2]);
  const minimum = text.match(/^(\d+)\+$/);
  if (minimum) return age >= Number(minimum[1]);
  return true;
}

export function isInBounds(coordinates, bounds) {
  if (!bounds) return true;
  return coordinates && coordinates.lat >= bounds.south && coordinates.lat <= bounds.north
    && coordinates.lng >= bounds.west && coordinates.lng <= bounds.east;
}
