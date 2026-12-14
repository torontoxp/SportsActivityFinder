import { DAYS, getCentreCoordinates, includesAge, isInBounds, parseTime } from "./explore.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export function getWeekDates(now) {
  const monday = Date.UTC(now.year, now.month - 1, now.date) - DAYS.indexOf(now.day) * DAY_MS;
  return DAYS.map((day, index) => {
    const date = new Date(monday + index * DAY_MS);
    return {
      day,
      date: date.getUTCDate(),
      month: new Intl.DateTimeFormat("en-CA", { month: "short", timeZone: "UTC" }).format(date),
      iso: date.toISOString().slice(0, 10),
      isToday: day === now.day,
    };
  });
}

export function filterDailySchedules(rows, { day, cost, time, age, areaBounds, sport }) {
  return rows.flatMap((row) => {
    if (row.day_of_week !== day) return [];
    if (sport && row.sport !== sport) return [];
    if (cost === "free" && !row.isFree) return [];
    if (age !== "" && !includesAge(row.age_group, age)) return [];
    const coordinates = getCentreCoordinates(row);
    if (!isInBounds(coordinates, areaBounds)) return [];

    const slots = (row.slots || []).filter((slot) => {
      const start = parseTime(slot.split("-")[0]);
      if (time === "morning") return start != null && start < 720;
      if (time === "afternoon") return start != null && start >= 720 && start < 960;
      if (time === "evening") return start != null && start >= 960;
      return true;
    });
    if (!slots.length) return [];
    const firstStart = Math.min(...slots.map((slot) => parseTime(slot.split("-")[0]) ?? 9999));
    return [{ ...row, slots, firstStart, coordinates }];
  });
}

export function isPastSlot(slot, selectedDateIso, now) {
  if (!selectedDateIso) return false;
  const todayIso = `${now.year}-${String(now.month).padStart(2, "0")}-${String(now.date).padStart(2, "0")}`;
  if (selectedDateIso !== todayIso) return selectedDateIso < todayIso;

  const [startText, endText] = slot.split("-");
  const start = parseTime(startText);
  const end = parseTime(endText);
  if (end == null) return false;
  const effectiveEnd = start != null && end <= start ? end + 1440 : end;
  return effectiveEnd <= now.minutes;
}

export function filterCurrentAndUpcoming(rows, currentMinutes) {
  return rows.flatMap((row) => {
    const remaining = (row.slots || []).map((slot) => {
      const [startText, endText] = slot.split("-");
      return { slot, start: parseTime(startText), end: parseTime(endText) };
    }).filter(({ start, end }) => start != null && end != null
      && (end <= start ? end + 1440 : end) > currentMinutes);
    if (!remaining.length) return [];

    const active = remaining.filter(({ start }) => start <= currentMinutes);
    const relevant = active.length ? active : remaining;
    return [{
      ...row,
      slots: remaining.map(({ slot }) => slot),
      nowStatus: {
        isCurrent: active.length > 0,
        start: Math.min(...relevant.map(({ start }) => start)),
      },
    }];
  });
}

export function compareUpcomingRows(a, b) {
  return Number(b.nowStatus.isCurrent) - Number(a.nowStatus.isCurrent)
    || a.nowStatus.start - b.nowStatus.start;
}
