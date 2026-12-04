import React, { useEffect, useRef, useState } from 'react';
import { Circle, CircleMarker, MapContainer, Marker, Polyline, TileLayer, useMap } from 'react-leaflet';
import { divIcon, type Marker as LeafletMarker } from 'leaflet';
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
  const [trail, setTrail] = useState<[number, number][]>([]);
  const markerRef = useRef<LeafletMarker | null>(null);
  const initialPosition = useRef<[number, number]>([location.latitude, location.longitude]);

  useEffect(() => {
    const point: [number, number] = [location.latitude, location.longitude];
    setTrail((previous) => {
      const last = previous[previous.length - 1];
      if (last && last[0] === point[0] && last[1] === point[1]) return previous;
      return [...previous, point].slice(-40);
    });
  }, [location.latitude, location.longitude, location.recordedAt]);

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) return;
    const from = marker.getLatLng();
    const to: [number, number] = [location.latitude, location.longitude];
    const startedAt = performance.now();
    const duration = 1200;
    let frame = 0;

    const animate = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = progress * progress * (3 - 2 * progress);
      const next: [number, number] = [
        from.lat + (to[0] - from.lat) * eased,
        from.lng + (to[1] - from.lng) * eased,
      ];
      marker.setLatLng(next);
      if (progress < 1) {
        frame = requestAnimationFrame(animate);
      }
    };

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [location.latitude, location.longitude]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const stale = now - new Date(location.recordedAt).getTime() > STALE_AFTER_MS;
  const position: [number, number] = [location.latitude, location.longitude];
  const color = stale ? '#8a8f98' : '#2563eb';
  const vehicleIcon = divIcon({
    className: 'courier-live-marker',
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    html: `<div class="courier-vehicle-body" style="transform:rotate(${location.headingDegrees ?? 0}deg)">
      <svg viewBox="0 0 40 40" role="img" aria-label="Courier vehicle">
        <path d="M12 7h16a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V11a4 4 0 0 1 4-4Z" fill="#1477c9" stroke="white" stroke-width="2"/>
        <path d="M12 13h16v8H12z" rx="2" fill="#dff4ff"/>
        <path d="M12 26h16v5H12z" fill="#0c4a7d"/>
        <circle cx="13" cy="31" r="2" fill="#182b3d"/><circle cx="27" cy="31" r="2" fill="#182b3d"/>
      </svg>
    </div>`,
  });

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
        {trail.length > 1 && (
          <Polyline positions={trail} pathOptions={{ color, weight: 5, opacity: 0.7, lineCap: 'round' }} />
        )}
        {trail.length > 1 && (
          <CircleMarker center={trail[0]} radius={5} pathOptions={{ color: '#fff', weight: 2, fillColor: '#10b981', fillOpacity: 1 }} />
        )}
        {location.accuracyMeters != null && location.accuracyMeters > 0 && (
          <Circle center={position} radius={location.accuracyMeters} pathOptions={{ color, weight: 1, fillOpacity: 0.08 }} />
        )}
        <Marker ref={markerRef} position={initialPosition.current} icon={vehicleIcon} zIndexOffset={1000} />
        <FollowCourier latitude={location.latitude} longitude={location.longitude} />
      </MapContainer>
    </section>
  );
};

export default CourierLiveMap;
