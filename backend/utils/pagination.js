"use strict";

function positiveSafeInteger(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function getPagination(query = {}, options = {}) {
  const maxLimit = positiveSafeInteger(options.maxLimit, 500);
  const defaultLimit = Math.min(maxLimit, positiveSafeInteger(options.defaultLimit, 100));
  const limit = Math.min(maxLimit, positiveSafeInteger(query.limit, defaultLimit));
  const requestedPage = positiveSafeInteger(query.page, 1);
  const maxPage = Math.floor(Number.MAX_SAFE_INTEGER / limit) + 1;
  const page = Math.min(requestedPage, maxPage);
  const offset = (page - 1) * limit;

  return { page, limit, offset };
}

module.exports = { getPagination };
