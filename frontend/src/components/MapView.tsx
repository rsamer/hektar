import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polygon, Circle, useMap } from 'react-leaflet';
import L, { LatLngBounds } from 'leaflet';
import { useTranslation } from 'react-i18next';
import '../styles/MapView.css';

interface Coordinate {
  id: number;
  longitude: number;
  latitude: number;
  order: number;
}

interface Zone {
  id: number;
  name: string;
  coordinates: Coordinate[];
  area_m2?: number;
}

interface MapViewProps {
  zone: Zone;
  collectionId: number;
  onCoordinateChange?: (coordinateId: number, latitude: number, longitude: number) => void;
  onAddCoordinate?: (latitude: number, longitude: number) => void;
  enableLiveMode?: boolean;
}

const FitBounds: React.FC<{ bounds: LatLngBounds | null }> = ({ bounds }) => {
  const map = useMap();
  useEffect(() => {
    if (bounds) {
      map.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [bounds, map]);
  return null;
};

const FollowCurrentPosition: React.FC<{ position: [number, number] | null; enabled: boolean }> = ({ position, enabled }) => {
  const map = useMap();
  useEffect(() => {
    if (enabled && position) {
      map.setView(position, Math.max(map.getZoom(), 18), { animate: true });
    }
  }, [enabled, position, map]);
  return null;
};

// Create a custom area label icon
const AreaLabelIcon = (area_m2: number) => {
  const hectares = (area_m2 / 10000).toFixed(2);
  const acres = (area_m2 / 4046.86).toFixed(2);
  
  return L.divIcon({
    html: `<div style="
      background: rgba(255, 255, 255, 0.95);
      border: 2px solid #ff5722;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 14px;
      font-weight: bold;
      color: #333;
      text-align: center;
      box-shadow: 0 2px 4px rgba(0,0,0,0.2);
      white-space: nowrap;
    ">
      <div>${hectares} ha</div>
      <div style="font-size: 12px; color: #666;">${acres} ac</div>
    </div>`,
    iconSize: [100, 50],
    iconAnchor: [50, 25],
    className: 'area-label-icon',
  });
};

export const MapView: React.FC<MapViewProps> = ({ zone, onCoordinateChange, onAddCoordinate, enableLiveMode = false }) => {
  const { t } = useTranslation();
  const [bounds, setBounds] = useState<LatLngBounds | null>(null);
  const [centroid, setCentroid] = useState<[number, number] | null>(null);
  const [isSatelliteView, setIsSatelliteView] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [liveMode, setLiveMode] = useState(false);
  const [gpsPermission, setGpsPermission] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [currentPosition, setCurrentPosition] = useState<[number, number] | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [defaultCenter, setDefaultCenter] = useState<[number, number]>([47.5162, 14.5501]);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.matchMedia('(max-width: 768px)').matches);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    const checkPermission = async () => {
      if (!('permissions' in navigator)) return;
      try {
        const status = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        setGpsPermission(status.state);
        status.onchange = () => setGpsPermission(status.state);
      } catch {
        // no-op
      }
    };
    checkPermission();
  }, []);

  useEffect(() => {
    if (!enableLiveMode || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCurrentPosition([position.coords.latitude, position.coords.longitude]);
      },
      () => {
        // fallback stays Austria center
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 5000 }
    );
  }, [enableLiveMode]);

  useEffect(() => {
    if (zone.coordinates && zone.coordinates.length > 0) {
      const lats = zone.coordinates.map((c) => c.latitude);
      const lngs = zone.coordinates.map((c) => c.longitude);
      const newBounds = new LatLngBounds(
        [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]]
      );
      setBounds(newBounds);

      // Calculate centroid for area label
      const avgLat = lats.reduce((a, b) => a + b, 0) / lats.length;
      const avgLng = lngs.reduce((a, b) => a + b, 0) / lngs.length;
      setCentroid([avgLat, avgLng]);
    }
  }, [zone.coordinates]);

  const handleMarkerDragEnd = (coord: Coordinate, latLng: any) => {
    if (onCoordinateChange) {
      onCoordinateChange(coord.id, latLng.lat, latLng.lng);
    }
  };

  useEffect(() => {
    if (!enableLiveMode || !liveMode || !navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        setCurrentPosition([latitude, longitude]);
        setGpsAccuracy(accuracy || null);
        setGpsPermission('granted');
      },
      () => {
        setGpsPermission('denied');
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 10000,
      }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [liveMode, enableLiveMode]);

  useEffect(() => {
    if (currentPosition) {
      setDefaultCenter(currentPosition);
    } else {
      setDefaultCenter([47.5162, 14.5501]);
    }
  }, [currentPosition]);

  const playPinSound = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      setTimeout(() => {
        osc.stop();
        ctx.close();
      }, 120);
    } catch {
      // ignore audio failures
    }
  };

  const haversineMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const toRad = (v: number) => (v * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const gpsFixGood = gpsAccuracy !== null && gpsAccuracy <= 20;

  const handleAddCurrentPosition = () => {
    if (!onAddCoordinate || !currentPosition || !gpsFixGood) return;
    const [lat, lng] = currentPosition;
    const hasNearDuplicate = zone.coordinates.some((coord) =>
      haversineMeters(lat, lng, coord.latitude, coord.longitude) < 2
    );
    if (hasNearDuplicate) return;
    onAddCoordinate(lat, lng);
    playPinSound();
  };

  const polygonCoords = zone.coordinates
    .sort((a, b) => a.order - b.order)
    .map((c) => [c.latitude, c.longitude] as [number, number]);

  return (
    <div className="map-view">
      <div style={{ position: 'relative' }}>
        <MapContainer center={defaultCenter} zoom={19} className="map-container">
          {isSatelliteView ? (
            <TileLayer
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              attribution="&copy; Esri"
            />
          ) : (
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution="&copy; OpenStreetMap contributors"
            />
          )}
          
          {polygonCoords.length >= 3 && (
            <Polygon
              positions={polygonCoords}
              color="red"
              weight={2}
              opacity={0.7}
              fillOpacity={0.2}
            />
          )}

          {zone.coordinates.map((coord, idx) => (
            <Marker
              key={coord.id}
              position={[coord.latitude, coord.longitude]}
              draggable={!!onCoordinateChange}
              eventHandlers={{
                dragend: (e) => handleMarkerDragEnd(coord, e.target.getLatLng()),
              }}
            >
              <Popup>
                {t('zones.point', { index: idx + 1 })}: {coord.latitude.toFixed(6)}°N, {coord.longitude.toFixed(6)}°E
                {zone.area_m2 && <p>{t('zones.area')}: {(zone.area_m2 / 10000).toFixed(2)} ha</p>}
              </Popup>
            </Marker>
          ))}

          {enableLiveMode && liveMode && currentPosition && (
            <>
              <FollowCurrentPosition position={currentPosition} enabled={liveMode} />
              <Circle
                center={currentPosition}
                radius={Math.max(gpsAccuracy || 8, 8)}
                pathOptions={{ color: '#1a73e8', fillColor: '#1a73e8', fillOpacity: 0.15, weight: 1 }}
              />
              <Marker position={currentPosition} icon={L.divIcon({
                html: `<div style="width:16px;height:16px;background:#1a73e8;border:3px solid #fff;border-radius:50%;box-shadow:0 0 0 8px rgba(26,115,232,0.22);animation:pulse 1.6s infinite;"></div>
                <style>@keyframes pulse{0%{transform:scale(0.95)}70%{transform:scale(1.08)}100%{transform:scale(0.95)}}</style>`,
                iconSize: [20, 20],
                iconAnchor: [10, 10],
                className: 'live-location-marker',
              })} interactive={false} />
            </>
          )}

          {zone.area_m2 && centroid && (
            <Marker
              position={centroid}
              icon={AreaLabelIcon(zone.area_m2)}
              interactive={false}
            />
          )}

          {(!currentPosition || !enableLiveMode) && <FitBounds bounds={bounds} />}
        </MapContainer>

        <button
          onClick={() => setIsSatelliteView(!isSatelliteView)}
          style={{
            position: 'absolute',
            top: '10px',
            right: '10px',
            zIndex: 1000,
            padding: '8px 12px',
            backgroundColor: 'white',
            border: '2px solid #ccc',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: 'bold',
            boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
          }}
        >
          {isSatelliteView ? t('map.mapView') : t('map.satelliteView')}
        </button>
        {enableLiveMode && liveMode && gpsPermission === 'denied' && (
          <div className="gps-warning-overlay">⚠️ {t('zones.gpsDeniedHint')}</div>
        )}
      </div>

      {zone.area_m2 && (
        <div className="map-info">
          <h3>{t('map.zoneArea')}</h3>
          <p>{(zone.area_m2 / 10000).toFixed(2)} {t('map.hectares')} ({(zone.area_m2 / 4046.86).toFixed(2)} {t('map.acres')})</p>
        </div>
      )}

      {isMobile && enableLiveMode && (
        <div className="live-controls">
          <button
            type="button"
            className={`live-toggle-btn ${liveMode ? 'active' : ''}`}
            onClick={() => setLiveMode((prev) => !prev)}
          >
            <span className={`live-dot ${liveMode ? 'active' : ''}`} />
            📡 {t('zones.live')}
          </button>
          {liveMode && (
            <>
              <button
                type="button"
                className="live-add-button"
                onClick={handleAddCurrentPosition}
                disabled={gpsPermission === 'denied' || !gpsFixGood}
              >
                {t('zones.addCurrentPosition')}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
