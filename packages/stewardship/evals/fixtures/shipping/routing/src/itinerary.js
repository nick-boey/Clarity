// Itineraries and their legs.

/** One leg of an itinerary. */
export function makeLeg({ voyageNumber, loadsAt, unloadsAt, loadTime, unloadTime }) {
  return { voyageNumbers: [voyageNumber], loadsAt, unloadsAt, loadTime, unloadTime };
}

/** The voyage a leg is sailed on. */
export function voyageOf(leg) {
  return leg.voyageNumbers[0];
}

/** An itinerary. Cargo collected at its origin has no legs. */
export function makeItinerary(legs = []) {
  return { legs };
}

/** How many hops the cargo makes. */
export function countHops(itinerary) {
  return itinerary.legs.length;
}

/** How long the whole trip takes, in hours. */
export function tripDuration(itinerary) {
  if (itinerary.legs.length === 0) return 0;
  const first = itinerary.legs[0];
  const last = itinerary.legs.at(-1);
  return (Date.parse(last.unloadTime) - Date.parse(first.loadTime)) / 3_600_000;
}

/** The places where the cargo changes from one voyage to the next. */
export function transfers(itinerary) {
  const segments = itinerary.legs;
  return segments.slice(1).map((leg) => leg.loadsAt);
}
