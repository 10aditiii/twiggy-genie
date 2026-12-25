// ETA formula (documented in ARCHITECTURE.md):
//   ETA minutes = prep minutes + travel minutes
//   travel minutes = ceil(distance_km / RIDER_SPEED_KMPH * 60) + PICKUP_BUFFER_MIN
// distance_km is the straight-line (haversine) distance between restaurant and user.
// For a restaurant in search results, "prep" is its average dish prep time.
// For an order, "prep" is the slowest dish in the cart (the kitchen cooks in parallel).

export const RIDER_SPEED_KMPH = 20; // typical city two-wheeler speed incl. traffic
export const PICKUP_BUFFER_MIN = 5; // rider reaching the restaurant + handover

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function travelMinutes(distanceKm: number): number {
  return Math.ceil((distanceKm / RIDER_SPEED_KMPH) * 60) + PICKUP_BUFFER_MIN;
}

export function etaMinutes(prepMinutes: number, distanceKm: number): number {
  return prepMinutes + travelMinutes(distanceKm);
}

/** Delivery fee: ₹20 base + ₹8 per km, rounded. Kept simple and explainable. */
export function deliveryFee(distanceKm: number): number {
  return Math.round(20 + 8 * distanceKm);
}

/** Default delivery point per city (used for eval users who only give a city). */
export const CITY_CENTERS: Record<string, { lat: number; lng: number; address: string }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946, address: "MG Road, Bengaluru" },
  Mumbai: { lat: 19.076, lng: 72.8777, address: "Bandra Kurla Complex, Mumbai" },
  Delhi: { lat: 28.6139, lng: 77.209, address: "Connaught Place, New Delhi" },
  Hyderabad: { lat: 17.385, lng: 78.4867, address: "Banjara Hills, Hyderabad" },
  Chennai: { lat: 13.0827, lng: 80.2707, address: "T. Nagar, Chennai" },
  Pune: { lat: 18.5204, lng: 73.8567, address: "FC Road, Pune" },
};
export const CITIES = Object.keys(CITY_CENTERS);

export function normalizeCity(city: string): string | null {
  const c = city.trim().toLowerCase();
  const alias: Record<string, string> = { bangalore: "Bengaluru", bombay: "Mumbai", "new delhi": "Delhi", madras: "Chennai" };
  if (alias[c]) return alias[c];
  return CITIES.find((x) => x.toLowerCase() === c) ?? null;
}
