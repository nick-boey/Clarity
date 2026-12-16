import assert from "node:assert/strict";
import { test } from "node:test";
import { legsOf, nextStop, readFeed } from "../src/schedule.js";

const message = {
  voyage: "V100",
  ship: "MV Aurora",
  stops: [
    { port: "SESTO", eta: null, etd: "2026-03-01T08:00:00Z" },
    { port: "DEHAM", eta: "2026-03-03T08:00:00Z", etd: "2026-03-03T20:00:00Z" },
    { port: "NLRTM", eta: "2026-03-05T08:00:00Z", etd: null },
  ],
};

test("a message of the feed is read into a schedule", () => {
  const schedule = readFeed(message);
  assert.equal(schedule.voyageNumber, "V100");
  assert.equal(schedule.ship, "MV Aurora");
  assert.equal(schedule.stops.length, 3);
  assert.equal(nextStop(schedule, "SESTO").port, "DEHAM");
  assert.equal(nextStop(schedule, "NLRTM"), undefined);
});

test("a voyage has one leg between each pair of stops", () => {
  const legs = legsOf(readFeed(message));
  assert.deepEqual(
    legs.map((l) => `${l.from}-${l.to}`),
    ["SESTO-DEHAM", "DEHAM-NLRTM"],
  );
});
