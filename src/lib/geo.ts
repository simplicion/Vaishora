/**
 * Geographic calculation and Hyderabad locality coordinates.
 * Used for safe privacy-preserving distance estimation between customer and artist service areas.
 */

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface LocalityPoint extends GeoPoint {
  name: string;
  zone?: string;
}

/** Haversine formula to compute distance in kilometers between two lat/lng coordinates */
export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Standard coordinates for seeded Hyderabad localities (approximate centers) */
export const HYDERABAD_LOCALITY_COORDS: Record<string, { lat: number; lng: number; zone: string }> = {
  Gachibowli: { lat: 17.44, lng: 78.3489, zone: "West" },
  Kondapur: { lat: 17.47, lng: 78.3534, zone: "West" },
  Madhapur: { lat: 17.4483, lng: 78.3915, zone: "West" },
  "Hitech City": { lat: 17.4474, lng: 78.3762, zone: "West" },
  Kukatpally: { lat: 17.4933, lng: 78.398, zone: "West" },
  Miyapur: { lat: 17.4968, lng: 78.3547, zone: "West" },
  Manikonda: { lat: 17.3995, lng: 78.3846, zone: "West" },
  "Jubilee Hills": { lat: 17.4319, lng: 78.4073, zone: "Central" },
  "Banjara Hills": { lat: 17.4156, lng: 78.4357, zone: "Central" },
  Ameerpet: { lat: 17.4375, lng: 78.4483, zone: "Central" },
  Begumpet: { lat: 17.4447, lng: 78.4664, zone: "Central" },
  Somajiguda: { lat: 17.4265, lng: 78.4578, zone: "Central" },
  Mehdipatnam: { lat: 17.3916, lng: 78.4398, zone: "Central" },
  Tolichowki: { lat: 17.4018, lng: 78.4124, zone: "Central" },
  Secunderabad: { lat: 17.4399, lng: 78.4983, zone: "North" },
  Kompally: { lat: 17.5372, lng: 78.4878, zone: "North" },
  Uppal: { lat: 17.4056, lng: 78.5594, zone: "East" },
  Dilsukhnagar: { lat: 17.3688, lng: 78.5247, zone: "East" },
  "LB Nagar": { lat: 17.3457, lng: 78.5522, zone: "East" },
  Saroornagar: { lat: 17.3549, lng: 78.5369, zone: "East" },
  Meerpet: { lat: 17.3195, lng: 78.5273, zone: "East" },
  Charminar: { lat: 17.3616, lng: 78.4747, zone: "South" },
  Attapur: { lat: 17.3643, lng: 78.4304, zone: "South" },
};

/**
 * Finds the minimum distance from customer location to any of the artist's service areas.
 * Returns { exactMatch: boolean, minKm: number, nearestArea: string | null }
 */
export function getProximityToAreas(
  customerLocality: string | null,
  customerCoord: GeoPoint | null,
  serviceAreas: string[],
  serviceCoords: Array<{ name: string; lat: number; lng: number }> = []
): { exactMatch: boolean; minKm: number | null; nearestArea: string | null } {
  // If artist covers no specific areas, they serve all Hyderabad
  if (!serviceAreas || serviceAreas.length === 0) {
    return { exactMatch: true, minKm: 0, nearestArea: "Hyderabad" };
  }

  // 1. Check exact name match
  if (customerLocality) {
    const directHit = serviceAreas.some(
      (a) => a.toLowerCase() === customerLocality.toLowerCase()
    );
    if (directHit) {
      return { exactMatch: true, minKm: 0, nearestArea: customerLocality };
    }
  }

  // 2. Resolve customer coordinates
  let cLat: number | null = customerCoord?.lat ?? null;
  let cLng: number | null = customerCoord?.lng ?? null;

  if (customerLocality && (cLat == null || cLng == null)) {
    const known = HYDERABAD_LOCALITY_COORDS[customerLocality];
    if (known) {
      cLat = known.lat;
      cLng = known.lng;
    }
  }

  if (cLat == null || cLng == null) {
    return { exactMatch: false, minKm: null, nearestArea: serviceAreas[0] ?? null };
  }

  // 3. Find closest service area
  let minKm = Infinity;
  let nearestArea: string | null = null;

  // Use provided coordinates or look up from standard dictionary
  for (const area of serviceAreas) {
    const locCoord =
      serviceCoords.find((s) => s.name.toLowerCase() === area.toLowerCase()) ||
      HYDERABAD_LOCALITY_COORDS[area];

    if (locCoord && locCoord.lat != null && locCoord.lng != null) {
      const d = haversineKm(cLat, cLng, locCoord.lat, locCoord.lng);
      if (d < minKm) {
        minKm = d;
        nearestArea = area;
      }
    }
  }

  if (minKm === Infinity) {
    return { exactMatch: false, minKm: null, nearestArea: serviceAreas[0] ?? null };
  }

  return {
    exactMatch: minKm < 1.0,
    minKm: Math.round(minKm * 10) / 10,
    nearestArea,
  };
}
