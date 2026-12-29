import { test } from "node:test";
import assert from "node:assert/strict";
import { average, parseGlucose } from "./glucose.js";

test("parse decimal readings and distinguish blank from invalid input", () => {
  assert.throws(() => parseGlucose("  "), /Please enter/);
  for (const input of [
    "0x64",
    "1e2",
    "100.0",
    "abc",
    "39",
    "601",
    "100mg",
    "-50",
  ]) {
    assert.throws(() => parseGlucose(input), /whole number/);
  }
  for (const input of ["40", " 100 ", "600"])
    assert.equal(parseGlucose(input), Number(input));
});
test("round exact decimal ties upward at one decimal place", () => {
  assert.equal(average([]), null);
  for (const [last, expected] of [
    [106, "100.3"],
    [107, "100.4"],
    [108, "100.4"],
  ]) {
    assert.equal(average([...Array(19).fill(100), last]), expected);
  }
});
