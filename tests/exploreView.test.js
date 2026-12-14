import test from "node:test";
import assert from "node:assert/strict";
import { compareUpcomingRows, filterCurrentAndUpcoming, filterDailySchedules, isPastSlot } from "../src/lib/exploreView.js";

test("Now keeps active and future slots and removes finished sessions", () => {
  const rows = [
    { name: "Active", slots: ["9am-10am", "11am-12pm", "2pm-3pm"] },
    { name: "Later", slots: ["1pm-2pm"] },
    { name: "Finished", slots: ["8am-9am"] },
  ];
  const result = filterCurrentAndUpcoming(rows, 11 * 60 + 30);

  assert.deepEqual(result.map(({ name }) => name), ["Active", "Later"]);
  assert.deepEqual(result[0].slots, ["11am-12pm", "2pm-3pm"]);
  assert.deepEqual(result[0].nowStatus, { isCurrent: true, start: 660 });
  assert.deepEqual(result[1].nowStatus, { isCurrent: false, start: 780 });
});

test("Now puts active sessions before the soonest upcoming session", () => {
  const rows = filterCurrentAndUpcoming([
    { name: "Later", slots: ["3pm-4pm"] },
    { name: "Soon", slots: ["12pm-1pm"] },
    { name: "Active", slots: ["11am-12pm"] },
  ], 11 * 60 + 30);

  assert.deepEqual(rows.sort(compareUpcomingRows).map(({ name }) => name), ["Active", "Soon", "Later"]);
});

test("Now keeps a session that ends at midnight", () => {
  const rows = filterCurrentAndUpcoming([{ name: "Late", slots: ["10pm-12am"] }], 23 * 60);
  assert.deepEqual(rows.map(({ name }) => name), ["Late"]);
  assert.equal(rows[0].nowStatus.isCurrent, true);
});

test("Afternoon ends at 3:59 PM and evening starts at 4:00 PM", () => {
  const rows = [{
    day_of_week: "MON", community_center_id: "test", sport: "Basketball",
    slots: ["11:59am-12:30pm", "12pm-1pm", "3:59pm-5pm", "4pm-5pm"],
  }];
  const filters = { day: "MON", cost: "all", age: "", areaBounds: null, sport: "" };
  assert.deepEqual(filterDailySchedules(rows, { ...filters, time: "afternoon" })[0].slots,
    ["12pm-1pm", "3:59pm-5pm"]);
  assert.deepEqual(filterDailySchedules(rows, { ...filters, time: "evening" })[0].slots,
    ["4pm-5pm"]);
});

test("Past slots are determined by the selected Toronto date and end time", () => {
  const now = { year: 2026, month: 12, date: 14, minutes: 16 * 60 };
  assert.equal(isPastSlot("5pm-6pm", "2026-12-13", now), true);
  assert.equal(isPastSlot("3pm-4pm", "2026-12-14", now), true);
  assert.equal(isPastSlot("3:30pm-4:30pm", "2026-12-14", now), false);
  assert.equal(isPastSlot("11pm-12am", "2026-12-14", { ...now, minutes: 23 * 60 + 30 }), false);
  assert.equal(isPastSlot("9am-10am", "2026-12-15", now), false);
});
