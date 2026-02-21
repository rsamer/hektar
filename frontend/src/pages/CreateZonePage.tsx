import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { zonesAPI, collectionsAPI } from '../utils/api';
import { parseDMSCoordinate } from '../utils/coordinates';
import { MapContainer, TileLayer, Marker, Polygon, Popup, Circle, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import '../styles/CreateZone.css';

interface CoordinateInput {
  latitude: string;
  longitude: string;
  order: number;
  tempId?: string; // for tracking new coords before save
}

// Area label icon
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

// Current location icon (pulsing dot)
const CurrentLocationIcon = () => {
  return L.divIcon({
    html: `<div style="
      width: 16px;
      height: 16px;
      background: #2196F3;
      border: 3px solid white;
      border-radius: 50%;
      box-shadow: 0 0 0 2px #2196F3, 0 0 8px rgba(33, 150, 243, 0.5);
      animation: pulse 2s infinite;
    " class="current-location-pulse"></div>
    <style>
      @keyframes pulse {
        0% {
          box-shadow: 0 0 0 2px #2196F3, 0 0 8px rgba(33, 150, 243, 0.5);
        }
        50% {
          box-shadow: 0 0 0 6px rgba(33, 150, 243, 0.2), 0 0 15px rgba(33, 150, 243, 0.3);
        }
        100% {
          box-shadow: 0 0 0 2px #2196F3, 0 0 8px rgba(33, 150, 243, 0.5);
        }
      }
    </style>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    className: 'current-location-icon',
  });
};

const MapClickHandler: React.FC<{ onMapClick: (lat: number, lng: number) => void }> = ({ onMapClick }) => {
  useMapEvents({
    click: (event) => {
      onMapClick(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
};

const FollowLivePosition: React.FC<{ position: [number, number] | null; enabled: boolean }> = ({ position, enabled }) => {
  const map = useMapEvents({});
  useEffect(() => {
    if (enabled && position) {
      map.setView(position, Math.max(map.getZoom(), 18), { animate: true });
    }
  }, [enabled, position, map]);
  return null;
};

const FitCoordinateBounds: React.FC<{ coords: [number, number][]; enabled: boolean }> = ({ coords, enabled }) => {
  const map = useMapEvents({});
  useEffect(() => {
    if (!enabled || coords.length === 0) return;
    const bounds = L.latLngBounds(coords);
    map.fitBounds(bounds, { padding: [40, 40] });
  }, [enabled, coords, map]);
  return null;
};

export const CreateZonePage: React.FC = () => {
  const { collectionId } = useParams<{ collectionId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coordinates, setCoordinates] = useState<CoordinateInput[]>([]);
  const [coordinateText, setCoordinateText] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  // Map-related states
  const [showMapModal, setShowMapModal] = useState(false);
  const [markerToDelete, setMarkerToDelete] = useState<number | null>(null);
  const [isSatelliteView, setIsSatelliteView] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [liveMode, setLiveMode] = useState(false);
  const [gpsPermission, setGpsPermission] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [initialCenter, setInitialCenter] = useState<[number, number]>([47.5162, 14.5501]); // Austria default
  const [initialZoom, setInitialZoom] = useState<number>(19);
  const [currentLocation, setCurrentLocation] = useState<[number, number] | null>(null);
  const [areaM2, setAreaM2] = useState<number | null>(null);

  // Initialize map and geolocation on mount
  useEffect(() => {
    const fetchCollectionZones = async () => {
      try {
        if (!collectionId) return;

        await collectionsAPI.get(Number(collectionId));

        // Check if mobile
        const isMobileDevice = window.matchMedia('(max-width: 768px)').matches ||
                                /mobile|android|iphone|ipad/i.test(navigator.userAgent);

        // Preserve existing center/zoom unless GPS is available.

        // Request geolocation on mobile
        if (isMobileDevice && navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              const { latitude, longitude } = position.coords;
              setCurrentLocation([latitude, longitude]);
              setInitialCenter([latitude, longitude]);
              setInitialZoom(19);
            },
            (error) => {
              console.log('Geolocation not available:', error.message);
              // Fallback to Austria/collection centroid
            }
          );
        }
      } catch (err) {
        console.error('Error fetching collection zones:', err);
      }
    };

    fetchCollectionZones();
  }, [collectionId]);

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

  // Calculate area from coordinates (shoelace formula)
  const calculateAreaFromCoordinates = (coords: CoordinateInput[]): number | null => {
    const validCoords = coords.filter(c => c.latitude && c.longitude);
    if (validCoords.length < 3) return null;

    let area = 0;
    for (let i = 0; i < validCoords.length; i++) {
      const j = (i + 1) % validCoords.length;
      const lat1 = parseFloat(validCoords[i].latitude);
      const lon1 = parseFloat(validCoords[i].longitude);
      const lat2 = parseFloat(validCoords[j].latitude);
      const lon2 = parseFloat(validCoords[j].longitude);
      area += (lon1 * lat2 - lon2 * lat1);
    }
    area = Math.abs(area) / 2;

    const metersPerDegree = 111000;
    return area * metersPerDegree * metersPerDegree;
  };

  const handleMarkerDragEnd = (index: number, latLng: any) => {
    const newCoords = [...coordinates];
    newCoords[index].latitude = latLng.lat.toString();
    newCoords[index].longitude = latLng.lng.toString();
    setCoordinates(newCoords);
    
    const area = calculateAreaFromCoordinates(newCoords);
    setAreaM2(area);
  };

  const handleAddCoordinateFromMap = (lat: number, lng: number) => {
    const tempId = `temp-${Date.now()}`;
    const newCoords = [
      ...coordinates,
      { latitude: lat.toFixed(6), longitude: lng.toFixed(6), order: coordinates.length + 1, tempId },
    ];
    setCoordinates(newCoords);
    const area = calculateAreaFromCoordinates(newCoords);
    setAreaM2(area);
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
      // ignore
    }
  };

  const handleAddCurrentPosition = () => {
    if (!currentLocation || !gpsFixGood) return;
    const [lat, lng] = currentLocation;
    const hasNearDuplicate = coordinates.some((coord) => {
      const coordLat = parseFloat(coord.latitude);
      const coordLng = parseFloat(coord.longitude);
      if (isNaN(coordLat) || isNaN(coordLng)) return false;
      return haversineMeters(lat, lng, coordLat, coordLng) < 2;
    });
    if (hasNearDuplicate) return;
    handleAddCoordinateFromMap(lat, lng);
    playPinSound();
  };

  const handleRemoveCoordinate = (index: number) => {
    const newCoords = coordinates.filter((_, i) => i !== index);
    setCoordinates(newCoords.map((c, i) => ({ ...c, order: i + 1 })));
    
    const area = calculateAreaFromCoordinates(newCoords);
    setAreaM2(area);
  };

  const handleCoordinateChange = (
    index: number,
    field: 'latitude' | 'longitude',
    value: string
  ) => {
    const newCoords = [...coordinates];
    newCoords[index][field] = value;
    setCoordinates(newCoords);
    
    const area = calculateAreaFromCoordinates(newCoords);
    setAreaM2(area);
  };

  const parseBulkCoordinates = () => {
    const lines = coordinateText.trim().split('\n');
    const parsed: CoordinateInput[] = [];

    lines.forEach((line, index) => {
      const parts = line.split(/[\s,;]+/).filter((p) => p);
      if (parts.length >= 2) {
        parsed.push({
          latitude: parts[0],
          longitude: parts[1],
          order: index + 1,
        });
      }
    });

    if (parsed.length > 0) {
      setCoordinates(parsed);
      setCoordinateText('');
      const area = calculateAreaFromCoordinates(parsed);
      setAreaM2(area);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const parsedCoordinates = coordinates.map((coord) => {
        const lat = parseDMSCoordinate(coord.latitude);
        const lon = parseDMSCoordinate(coord.longitude);

        if (lat === null || lon === null) {
          throw new Error(`${t('messages.invalidCoordinate')}: ${coord.latitude}, ${coord.longitude}`);
        }

        return {
          latitude: lat,
          longitude: lon,
          order: coord.order,
        };
      });

      if (parsedCoordinates.length < 3) {
        throw new Error(t('messages.minimumCoordinates'));
      }

      await zonesAPI.create({
        name,
        description,
        collection_id: Number(collectionId),
        coordinates: parsedCoordinates,
      });

      navigate(`/collections/${collectionId}`);
    } catch (err: any) {
      setError(err.message || err.response?.data?.detail || t('zones.createFailed'));
    } finally {
      setLoading(false);
    }
  };

  // Calculate polygon coordinates for preview
  const polygonCoords = coordinates
    .filter(c => c.latitude && c.longitude)
    .map((c) => [parseFloat(c.latitude), parseFloat(c.longitude)] as [number, number]);
  const gpsFixGood = gpsAccuracy !== null && gpsAccuracy <= 20;

  useEffect(() => {
    if (!liveMode || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        setCurrentLocation([latitude, longitude]);
        setGpsAccuracy(accuracy || null);
        setGpsPermission('granted');
      },
      () => {
        setGpsPermission('denied');
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [liveMode]);

  return (
    <div className="create-zone-container">
      <button onClick={() => navigate(`/collections/${collectionId}`)} className="back-button">
        {t('zones.back')}
      </button>

      <h1>{t('zones.createNew')}</h1>

      {error && <div className="error-message">{error}</div>}

      <form onSubmit={handleSubmit} className="create-zone-form">
        <div className="form-group">
          <label>{t('zones.formNameLabel')}</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label>{t('zones.description')}</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
          />
        </div>

        {/* Interactive Map */}
        <div className="form-group">
          <label>{t('zones.interactiveMap')} ({t('zones.dragMarkers')})</label>
          <button
            type="button"
            onClick={() => setShowMapModal(true)}
            className="secondary-button"
            style={{ marginBottom: '10px' }}
          >
            {t('zones.showMap')}
          </button>
        </div>

        {/* Bulk Import */}
        <div className="form-group">
          <label>{t('zones.bulkImportLabel')}</label>
          <textarea
            value={coordinateText}
            onChange={(e) => setCoordinateText(e.target.value)}
            placeholder={t('zones.bulkImportPlaceholder')}
            rows={4}
          />
          <button
            type="button"
            onClick={parseBulkCoordinates}
            className="secondary-button"
          >
            {t('zones.parseCoordinates')}
          </button>
        </div>

        {/* Manual Coordinates */}
        <div className="form-group">
          <label>{t('zones.coordinatesLabel')}</label>
          <div className="coordinates-list">
            {coordinates.map((coord, index) => (
              <div key={coord.tempId || index} className="coordinate-row">
                <input
                  type="text"
                  placeholder={t('zones.latitudePlaceholder')}
                  value={coord.latitude}
                  onChange={(e) =>
                    handleCoordinateChange(index, 'latitude', e.target.value)
                  }
                  required
                />
                <input
                  type="text"
                  placeholder={t('zones.longitudePlaceholder')}
                  value={coord.longitude}
                  onChange={(e) =>
                    handleCoordinateChange(index, 'longitude', e.target.value)
                  }
                  required
                />
                {coordinates.length > 3 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveCoordinate(index)}
                    className="delete-button"
                  >
                    {t('zones.delete')}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <button type="submit" disabled={loading} className="primary-button">
          {loading ? t('zones.creating') : t('zones.createButton')}
        </button>
      </form>

      {showMapModal && (
        <div className="map-modal-overlay" onClick={() => setShowMapModal(false)}>
          <div className="map-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="map-modal-header">
              <h2>{t('zones.interactiveMap')}</h2>
              <div style={{ display: 'flex', gap: '8px' }}>
                {isMobile && (
                  <button
                    type="button"
                    className={`live-toggle-button ${liveMode ? 'active' : ''}`}
                    onClick={() => setLiveMode((prev) => !prev)}
                  >
                    <span className="live-dot" />
                    📡 {t('zones.live')}
                  </button>
                )}
                <button
                  type="button"
                  className="map-modal-close"
                  onClick={() => {
                    setShowMapModal(false);
                    setLiveMode(false);
                  }}
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
            <p className="map-modal-hint">{t('zones.mapClickHint')}</p>
            <div className="map-modal-body">
              <MapContainer center={initialCenter} zoom={initialZoom} className="map-container">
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
                <MapClickHandler onMapClick={handleAddCoordinateFromMap} />
                <FollowLivePosition position={currentLocation} enabled={false} />
                <FitCoordinateBounds coords={polygonCoords} enabled={!currentLocation} />

                {polygonCoords.length >= 3 && (
                  <Polygon
                    positions={polygonCoords}
                    color="red"
                    weight={2}
                    opacity={0.7}
                    fillOpacity={0.2}
                  />
                )}

                {coordinates.map((coord, idx) => {
                  const lat = parseFloat(coord.latitude);
                  const lng = parseFloat(coord.longitude);
                  if (isNaN(lat) || isNaN(lng)) return null;

                  return (
                    <Marker
                      key={coord.tempId || idx}
                      position={[lat, lng]}
                      draggable={true}
                      eventHandlers={{
                        dragend: (e) => handleMarkerDragEnd(idx, e.target.getLatLng()),
                        click: () => setMarkerToDelete(idx),
                      }}
                    >
                      <Popup>
                        {t('zones.point', { index: idx + 1 })}: {lat.toFixed(6)}°N, {lng.toFixed(6)}°E
                      </Popup>
                    </Marker>
                  );
                })}

                {currentLocation && (
                  <>
                    {liveMode && gpsAccuracy !== null && (
                      <Circle
                        center={currentLocation}
                        radius={Math.max(gpsAccuracy, 8)}
                        pathOptions={{ color: '#1a73e8', fillColor: '#1a73e8', fillOpacity: 0.15, weight: 1 }}
                      />
                    )}
                    <Marker
                      position={currentLocation}
                      icon={CurrentLocationIcon()}
                      interactive={false}
                    />
                  </>
                )}

                {areaM2 && polygonCoords.length >= 3 && (() => {
                  const centLat = polygonCoords.reduce((a, c) => a + c[0], 0) / polygonCoords.length;
                  const centLng = polygonCoords.reduce((a, c) => a + c[1], 0) / polygonCoords.length;
                  return (
                    <Marker
                      position={[centLat, centLng]}
                      icon={AreaLabelIcon(areaM2)}
                      interactive={false}
                    />
                  );
                })()}
              </MapContainer>
              <button
                type="button"
                className="map-toggle-button"
                onClick={() => setIsSatelliteView((prev) => !prev)}
              >
                {isSatelliteView ? t('map.mapView') : t('map.satelliteView')}
              </button>
            </div>
            {areaM2 && (
              <div className="map-info">
                <p><strong>{t('zones.previewArea')}:</strong> {(areaM2 / 10000).toFixed(2)} ha ({(areaM2 / 4046.86).toFixed(2)} ac)</p>
              </div>
            )}
          </div>
        </div>
      )}

      {showMapModal && liveMode && isMobile && (
        <div className="live-map-overlay">
          <div className="live-map-header">
            <button type="button" className="map-modal-close" onClick={() => setLiveMode(false)}>
              {t('zones.back')}
            </button>
            <span className="live-title"><span className="live-dot active" /> 📡 {t('zones.live')}</span>
          </div>
          <div className="live-map-body">
            <MapContainer center={initialCenter} zoom={initialZoom} className="map-container">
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
              <MapClickHandler onMapClick={handleAddCoordinateFromMap} />
              <FollowLivePosition position={currentLocation} enabled={liveMode} />
              <FitCoordinateBounds coords={polygonCoords} enabled={!currentLocation} />

              {polygonCoords.length >= 3 && (
                <Polygon positions={polygonCoords} color="red" weight={2} opacity={0.7} fillOpacity={0.2} />
              )}
              {coordinates.map((coord, idx) => {
                const lat = parseFloat(coord.latitude);
                const lng = parseFloat(coord.longitude);
                if (isNaN(lat) || isNaN(lng)) return null;
                return (
                  <Marker
                    key={coord.tempId || idx}
                    position={[lat, lng]}
                    draggable={true}
                    eventHandlers={{
                      dragend: (e) => handleMarkerDragEnd(idx, e.target.getLatLng()),
                      click: () => setMarkerToDelete(idx),
                    }}
                  />
                );
              })}
              {currentLocation && gpsAccuracy !== null && (
                <Circle
                  center={currentLocation}
                  radius={Math.max(gpsAccuracy, 8)}
                  pathOptions={{ color: '#1a73e8', fillColor: '#1a73e8', fillOpacity: 0.15, weight: 1 }}
                />
              )}
              {currentLocation && (
                <Marker position={currentLocation} icon={CurrentLocationIcon()} interactive={false} />
              )}
            </MapContainer>
            {gpsPermission === 'denied' && (
              <div className="gps-warning-overlay">⚠️ {t('zones.gpsDeniedHint')}</div>
            )}
            <button
              type="button"
              className="live-add-button"
              onClick={handleAddCurrentPosition}
              disabled={gpsPermission === 'denied' || !gpsFixGood}
            >
              {t('zones.addCurrentPosition')}
            </button>
          </div>
        </div>
      )}

      {markerToDelete !== null && (
        <div className="point-delete-modal-overlay" onClick={() => setMarkerToDelete(null)}>
          <div className="point-delete-modal" onClick={(e) => e.stopPropagation()}>
            <p>{t('zones.confirmDeleteCoordinate')}</p>
            <div className="point-delete-actions">
              <button
                type="button"
                className="delete-button"
                onClick={() => {
                  handleRemoveCoordinate(markerToDelete);
                  setMarkerToDelete(null);
                }}
              >
                {t('zones.delete')}
              </button>
              <button type="button" className="secondary-button" onClick={() => setMarkerToDelete(null)}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
