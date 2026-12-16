// Choosing an itinerary for a cargo.
import { makeItinerary } from "./itinerary.js";

/** Whether an itinerary meets a route specification. */
export function satisfies(itinerary, routeSpecification) {
  const { legs } = itinerary;
  if (legs.length === 0) return routeSpecification.origin === routeSpecification.destination;
  return (
    legs[0].loadsAt === routeSpecification.origin &&
    legs.at(-1).unloadsAt === routeSpecification.destination &&
    Date.parse(legs.at(-1).unloadTime) <= Date.parse(routeSpecification.arrivalDeadline)
  );
}

/** The route candidates that could be offered for a route specification. */
export function routeCandidates(allCandidates, routeSpecification) {
  return allCandidates.filter((candidate) => satisfies(candidate, routeSpecification));
}

/** Assign a route candidate to a cargo. */
export function assignItinerary(cargo, routeCandidate) {
  return { ...cargo, itinerary: makeItinerary(routeCandidate.legs) };
}
