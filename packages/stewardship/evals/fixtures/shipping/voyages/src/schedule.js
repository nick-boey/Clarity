// Reads what the Carrier Schedule Feed sends into our own schedules.
//
// The feed is the carrier's, not ours. Its messages look like this:
//   { "voyage": "V100", "ship": "MV Aurora", "stops": [{ "port": "SESTO", "eta": null, "etd": "…" }] }

function toStop(entry) {
  return { port: entry.port, arrival: entry.eta, departure: entry.etd };
}

/** The schedule of one voyage, from one message of the feed. */
export function readFeed(message) {
  return { voyageNumber: message.voyage, ship: message.ship, stops: message.stops.map(toStop) };
}

/** The stop after the one at a port, or nothing when that was the last. */
export function nextStop(schedule, port) {
  const at = schedule.stops.findIndex((stop) => stop.port === port);
  return at >= 0 ? schedule.stops[at + 1] : undefined;
}

/** The legs of a voyage: each run from one stop to the next. */
export function legsOf(schedule) {
  return schedule.stops.slice(1).map((stop, i) => ({
    departure: schedule.stops[i].departure,
    arrival: stop.arrival,
    from: schedule.stops[i].port,
    to: stop.port,
  }));
}
