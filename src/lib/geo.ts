/** Sri Lanka's bounding box; pickup and delivery pins outside it are refused (the API applies the same rule). */
export const SRI_LANKA_BOUNDS = { minLat: 5.8, maxLat: 10.0, minLng: 79.4, maxLng: 82.0 } as const;

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export const isInSriLanka = ({ latitude, longitude }: GeoPoint) =>
  Number.isFinite(latitude) && Number.isFinite(longitude)
  && latitude >= SRI_LANKA_BOUNDS.minLat && latitude <= SRI_LANKA_BOUNDS.maxLat
  && longitude >= SRI_LANKA_BOUNDS.minLng && longitude <= SRI_LANKA_BOUNDS.maxLng;

/** Rounds to 7 decimals (about 1 cm), the precision the services store. */
export const roundCoordinate = (value: number) => Math.round(value * 1e7) / 1e7;

export const SRI_LANKA_DISTRICTS = [
  'Colombo', 'Gampaha', 'Kalutara', 'Kandy', 'Matale', 'Nuwara Eliya', 'Galle', 'Matara', 'Hambantota',
  'Jaffna', 'Kilinochchi', 'Mannar', 'Vavuniya', 'Mullaitivu', 'Batticaloa', 'Ampara', 'Trincomalee',
  'Kurunegala', 'Puttalam', 'Anuradhapura', 'Polonnaruwa', 'Badulla', 'Monaragala', 'Ratnapura', 'Kegalle',
] as const;
