import { useState } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair } from 'lucide-react';
import { isInSriLanka, roundCoordinate, type GeoPoint } from '../../lib/geo';

const TILE_URL = import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = '&copy; OpenStreetMap contributors';
/** Where the map opens before anything is pinned. It is only the view, never a value. */
const OVERVIEW_CENTER: [number, number] = [7.87, 80.77];

function ClickToPin({ onPick }: { onPick: (point: GeoPoint) => void }) {
  useMapEvents({ click: (event) => onPick({ latitude: event.latlng.lat, longitude: event.latlng.lng }) });
  return null;
}

interface Props {
  id: string;
  label: string;
  value: GeoPoint | null;
  onChange: (point: GeoPoint | null) => void;
  disabled?: boolean;
}

/**
 * Pick a location by tapping the map or with the device's position. Nothing is filled in until the user
 * does one of the two, and points outside Sri Lanka are refused.
 */
export function LocationPicker({ id, label, value, onChange, disabled }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const pick = (point: GeoPoint) => {
    if (disabled) return;
    const rounded = { latitude: roundCoordinate(point.latitude), longitude: roundCoordinate(point.longitude) };
    if (!isInSriLanka(rounded)) {
      setError('That point is outside Sri Lanka. Pin a location in Sri Lanka.');
      return;
    }
    setError(null);
    onChange(rounded);
  };

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setError('This browser cannot share its location. Tap the map instead.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        pick({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      },
      () => {
        setLocating(false);
        setError('Your location is not available. Allow location access or tap the map.');
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  };

  const center: [number, number] = value ? [value.latitude, value.longitude] : OVERVIEW_CENTER;
  return (
    <fieldset className="location-picker" aria-describedby={`${id}-status`} style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="form-label">{label}</legend>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={useMyLocation} disabled={disabled || locating}>
          <Crosshair size={14} /> {locating ? 'Finding you…' : 'Use my location'}
        </button>
        {value && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)} disabled={disabled}>
            Clear pin
          </button>
        )}
        <span id={`${id}-status`} style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          {value
            ? `Pinned at ${value.latitude.toFixed(5)}, ${value.longitude.toFixed(5)}`
            : 'Not pinned yet: tap the map or use your location.'}
        </span>
      </div>
      <MapContainer
        key={value ? 'pinned' : 'overview'}
        center={center}
        zoom={value ? 16 : 7}
        style={{ height: 260, width: '100%', borderRadius: 10 }}
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        <ClickToPin onPick={pick} />
        {value && (
          <CircleMarker center={[value.latitude, value.longitude]} radius={9}
            pathOptions={{ color: '#fff', weight: 3, fillColor: '#0ea5e9', fillOpacity: 1 }} />
        )}
      </MapContainer>
      {error && <p role="alert" className="text-danger" style={{ marginTop: 6 }}>{error}</p>}
    </fieldset>
  );
}

export default LocationPicker;
