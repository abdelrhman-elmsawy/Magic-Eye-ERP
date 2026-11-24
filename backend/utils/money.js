"use strict";

function toCents(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) throw new TypeError("Money value must be a finite number");
  const cents = Math.sign(amount) * Math.round(Math.abs(amount) * 100 + Number.EPSILON);
  if (!Number.isSafeInteger(cents)) throw new RangeError("Money value is outside the supported range");
  return cents;
}

function fromCents(cents) {
  if (!Number.isSafeInteger(cents)) throw new TypeError("Cents value must be a safe integer");
  return cents / 100;
}

function roundMoney(value) {
  return fromCents(toCents(value));
}

module.exports = { toCents, fromCents, roundMoney };
