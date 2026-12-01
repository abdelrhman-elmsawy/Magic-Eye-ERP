"use strict";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 366;

function parseDateKey(value) {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) return null;
  const date = new Date(value + "T00:00:00.000Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function resolvePerformanceRange(query = {}, now = new Date()) {
  const hasStart = query.startDate !== undefined && query.startDate !== "";
  const hasEnd = query.endDate !== undefined && query.endDate !== "";

  if (hasStart !== hasEnd) {
    const error = new Error("Both startDate and endDate are required");
    error.status = 400;
    throw error;
  }

  let start;
  let end;
  if (!hasStart) {
    end = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    start = addDays(end, -29);
  } else {
    start = parseDateKey(query.startDate);
    end = parseDateKey(query.endDate);
    if (!start || !end) {
      const error = new Error("Dates must be valid YYYY-MM-DD calendar dates");
      error.status = 400;
      throw error;
    }
  }

  if (start > end) {
    const error = new Error("startDate must be on or before endDate");
    error.status = 400;
    throw error;
  }

  const days = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  if (days > MAX_RANGE_DAYS) {
    const error = new Error("Date range cannot exceed 366 days");
    error.status = 400;
    throw error;
  }

  const previousEnd = addDays(start, -1);
  const previousStart = addDays(previousEnd, -(days - 1));

  return {
    startDate: dateKey(start),
    endDate: dateKey(end),
    days,
    previousStartDate: dateKey(previousStart),
    previousEndDate: dateKey(previousEnd)
  };
}

function percentageChange(current, previous) {
  const currentValue = Number(current) || 0;
  const previousValue = Number(previous) || 0;
  if (previousValue === 0) return currentValue === 0 ? 0 : null;
  return Number((((currentValue - previousValue) / Math.abs(previousValue)) * 100).toFixed(1));
}

module.exports = { MAX_RANGE_DAYS, resolvePerformanceRange, percentageChange };
