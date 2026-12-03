import React, { useEffect, useState } from 'react';
import { Circle, CircleMarker, MapContainer, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import type { CourierLocation } from '../hooks/useLiveTracking';

// OpenStreetMap's tile servers are for light use only; set VITE_MAP_TILE_URL to a provider in production
const TILE_URL = import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = import.meta.env.VITE_MAP_TILE_ATTRIBUTION
  || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Positions older than this are shown greyed out as last seen
const STALE_AFTER_MS = 2 * 60 * 1000;

function describeAge(recordedAt: string, now: number): string {
  const seconds = Math.max(0, Math.round((now - new Date(recordedAt).getTime()) / 1000));
  if (seconds < 10) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} min ago`;
}

// Keeps the courier in view as they move, without resetting the user's zoom
const FollowCourier: React.FC<{ latitude: number; longitude: number }> = ({ latitude, longitude }) => {
  const map = useMap();
  useEffect(() => {
    map.panTo([latitude, longitude], { animate: true });
  }, [map, latitude, longitude]);
  return null;
};

const CourierLiveMap: React.FC<{ location: CourierLocation }> = ({ location }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const stale = now - new Date(location.recordedAt).getTime() > STALE_AFTER_MS;
  const position: [number, number] = [location.latitude, location.longitude];
  const color = stale ? '#8a8f98' : '#2563eb';

  return (
    <section aria-label="Courier live location" style={{ margin: '12px 0 16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, fontSize: 12 }}>
        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span
            aria-hidden="true"
            style={{ width: 8, height: 8, borderRadius: '50%', background: stale ? '#8a8f98' : '#22c55e' }}
          />
          {stale ? 'Courier last seen' : 'Courier is on the way'}
        </strong>
        <span style={{ color: 'var(--text-muted)' }} title={new Date(location.recordedAt).toLocaleString()}>
          Updated {describeAge(location.recordedAt, now)}
        </span>
      </div>
      <MapContainer
        center={position}
        zoom={15}
        scrollWheelZoom={false}
        style={{ height: 260, width: '100%', borderRadius: 10, opacity: stale ? 0.75 : 1 }}
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        {location.accuracyMeters != null && location.accuracyMeters > 0 && (
          <Circle center={position} radius={location.accuracyMeters} pathOptions={{ color, weight: 1, fillOpacity: 0.08 }} />
        )}
        <CircleMarker center={position} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: color, fillOpacity: 1 }} />
        <FollowCourier latitude={location.latitude} longitude={location.longitude} />
      </MapContainer>
    </section>
  );
};

export default CourierLiveMap;
