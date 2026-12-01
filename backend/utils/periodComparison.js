"use strict";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_COMPARISON_DAYS = 366;

function parseDateKey(value, label) {
  const key = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    const error = new Error(label + " must use YYYY-MM-DD");
    error.status = 400;
    throw error;
  }

  const time = Date.parse(key + "T00:00:00.000Z");
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== key) {
    const error = new Error(label + " is not a valid calendar date");
    error.status = 400;
    throw error;
  }
  return { key, time };
}

function keyFromTime(time) {
  return new Date(time).toISOString().slice(0, 10);
}

function resolveComparisonPeriods({ startDate, endDate } = {}, todayLocal) {
  const today = parseDateKey(todayLocal, "Today's date");
  const hasStart = startDate !== undefined && startDate !== null && String(startDate).trim() !== "";
  const hasEnd = endDate !== undefined && endDate !== null && String(endDate).trim() !== "";

  if (hasStart !== hasEnd) {
    const error = new Error("Both startDate and endDate are required for a custom period");
    error.status = 400;
    throw error;
  }

  const end = hasEnd ? parseDateKey(endDate, "endDate") : today;
  const start = hasStart
    ? parseDateKey(startDate, "startDate")
    : { key: keyFromTime(end.time - 29 * DAY_MS), time: end.time - 29 * DAY_MS };

  if (start.time > end.time) {
    const error = new Error("startDate cannot be later than endDate");
    error.status = 400;
    throw error;
  }
  if (end.time > today.time) {
    const error = new Error("endDate cannot be in the future");
    error.status = 400;
    throw error;
  }

  const days = Math.floor((end.time - start.time) / DAY_MS) + 1;
  if (days > MAX_COMPARISON_DAYS) {
    const error = new Error("Comparison periods cannot exceed 366 days");
    error.status = 400;
    throw error;
  }

  const previousEndTime = start.time - DAY_MS;
  const previousStartTime = previousEndTime - (days - 1) * DAY_MS;

  return {
    days,
    current: { startDate: start.key, endDate: end.key },
    previous: {
      startDate: keyFromTime(previousStartTime),
      endDate: keyFromTime(previousEndTime)
    }
  };
}

module.exports = { MAX_COMPARISON_DAYS, resolveComparisonPeriods };
