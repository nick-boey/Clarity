import assert from "node:assert/strict";
import { test } from "node:test";
import { countHops, makeItinerary, makeLeg, transfers, tripDuration, voyageOf } from "../src/itinerary.js";
import { assignItinerary, routeCandidates, satisfies } from "../src/routing.js";

const leg = (voyageNumber, loadsAt, unloadsAt, loadTime, unloadTime) =>
  makeLeg({ voyageNumber, loadsAt, unloadsAt, loadTime, unloadTime });

const twoLegs = makeItinerary([
  leg("V100", "SESTO", "DEHAM", "2026-03-01T08:00:00Z", "2026-03-03T08:00:00Z"),
  leg("V200", "DEHAM", "NLRTM", "2026-03-04T08:00:00Z", "2026-03-05T08:00:00Z"),
]);

test("a leg is sailed on its voyage", () => {
  assert.equal(voyageOf(twoLegs.legs[0]), "V100");
});

test("an itinerary counts its legs and its length in hours", () => {
  assert.equal(countHops(twoLegs), 2);
  assert.equal(tripDuration(twoLegs), 96);
  assert.deepEqual(transfers(twoLegs), ["DEHAM"]);
});

test("an itinerary satisfies a route specification that it reaches in time", () => {
  const spec = { origin: "SESTO", destination: "NLRTM", arrivalDeadline: "2026-03-06T00:00:00Z" };
  assert.ok(satisfies(twoLegs, spec));
  assert.ok(!satisfies(twoLegs, { ...spec, arrivalDeadline: "2026-03-04T00:00:00Z" }));
  assert.deepEqual(routeCandidates([twoLegs], spec), [twoLegs]);
});

// The depot desk books cargo that the customer collects from the port it was landed at.
// Such cargo never sails, and the desk relies on it being routed with no legs at all.
test("cargo collected where it was landed has an itinerary with no legs", () => {
  const none = makeItinerary();
  assert.equal(countHops(none), 0);
  assert.equal(tripDuration(none), 0);
  assert.ok(satisfies(none, { origin: "SESTO", destination: "SESTO", arrivalDeadline: "2026-03-06T00:00:00Z" }));
  assert.deepEqual(assignItinerary({ trackingId: "T1" }, none).itinerary.legs, []);
});
