import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { zonesAPI } from '../utils/api';
import { parseDMSCoordinate } from '../utils/coordinates';
import { MapContainer, TileLayer, Marker, Polygon, Popup, Circle, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import '../styles/CreateZone.css';

interface CoordinateInput {
  id?: number;
  latitude: string;
  longitude: string;
  order: number;
  tempId?: string;
}

const AreaLabelIcon = (area_m2: number) => {
  const hectares = (area_m2 / 10000).toFixed(2);
  const acres = (area_m2 / 4046.86).toFixed(2);
  return L.divIcon({
    html: `<div style="background: rgba(255,255,255,0.95); border: 2px solid #ff5722; border-radius:8px; padding:8px 12px; font-size:14px; font-weight:700; color:#333; box-shadow:0 2px 4px rgba(0,0,0,0.2); white-space:nowrap;"><div>${hectares} ha</div><div style="font-size:12px;color:#666">${acres} ac</div></div>`,
    iconSize: [100, 50],
    iconAnchor: [50, 25],
    className: 'area-label-icon',
  });
};

const CurrentLocationIcon = () => {
  return L.divIcon({
    html: `<div style="width:16px;height:16px;background:#2196F3;border:3px solid white;border-radius:50%;box-shadow:0 0 0 2px #2196F3,0 0 8px rgba(33,150,243,0.5);animation:pulse 2s infinite" class="current-location-pulse"></div><style>@keyframes pulse{0%{box-shadow:0 0 0 2px #2196F3,0 0 8px rgba(33,150,243,0.5)}50%{box-shadow:0 0 0 6px rgba(33,150,243,0.2),0 0 15px rgba(33,150,243,0.3)}100%{box-shadow:0 0 0 2px #2196F3,0 0 8px rgba(33,150,243,0.5)}}</style>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    className: 'current-location-icon',
  });
};

const MapClickHandler: React.FC<{ onMapClick: (lat: number, lng: number) => void }> = ({ onMapClick }) => {
  useMapEvents({ click: (e) => onMapClick(e.latlng.lat, e.latlng.lng) });
  return null;
};

const FollowLivePosition: React.FC<{ position: [number, number] | null; enabled: boolean }> = ({ position, enabled }) => {
  const map = useMapEvents({});
  useEffect(() => {
    if (enabled && position) map.setView(position, Math.max(map.getZoom(), 18), { animate: true });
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

const calculateAreaFromCoordinates = (coords: CoordinateInput[]): number | null => {
  const valid = coords.filter((c) => c.latitude && c.longitude);
  if (valid.length < 3) return null;
  let area = 0;
  for (let i = 0; i < valid.length; i++) {
    const j = (i + 1) % valid.length;
    const lat1 = parseFloat(valid[i].latitude);
    const lon1 = parseFloat(valid[i].longitude);
    const lat2 = parseFloat(valid[j].latitude);
    const lon2 = parseFloat(valid[j].longitude);
    area += (lon1 * lat2 - lon2 * lat1);
  }
  area = Math.abs(area) / 2;
  const metersPerDegree = 111000;
  return area * metersPerDegree * metersPerDegree;
};

const haversineMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const EditZonePage: React.FC = () => {
  const { zoneId } = useParams<{ zoneId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [collectionId, setCollectionId] = useState<number | null>(null);
  const [coordinates, setCoordinates] = useState<CoordinateInput[]>([]);
  const [coordinateText, setCoordinateText] = useState('');
  const [areaM2, setAreaM2] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // map states
  const [showMapModal, setShowMapModal] = useState(false);
  const [markerToDelete, setMarkerToDelete] = useState<number | null>(null);
  const [isSatelliteView, setIsSatelliteView] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [liveMode, setLiveMode] = useState(false);
  const [gpsPermission, setGpsPermission] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [initialCenter, setInitialCenter] = useState<[number, number]>([47.5162, 14.5501]);
  const [initialZoom] = useState<number>(19);
  const [currentLocation, setCurrentLocation] = useState<[number, number] | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        if (!zoneId) throw new Error(t('zones.zoneIdMissing'));
        const zoneRes = await zonesAPI.get(parseInt(zoneId));
        setName(zoneRes.data.name);
        setDescription(zoneRes.data.description || '');
        setCollectionId(zoneRes.data.collection_id);
        const formatted = (zoneRes.data.coordinates || []).map((c: any) => ({ id: c.id, latitude: String(c.latitude), longitude: String(c.longitude), order: c.order }));
        setCoordinates(formatted);
        setAreaM2(calculateAreaFromCoordinates(formatted));
        if (formatted.length >= 1) {
          const lat = parseFloat(formatted[0].latitude);
          const lng = parseFloat(formatted[0].longitude);
          if (!isNaN(lat) && !isNaN(lng)) setInitialCenter([lat, lng]);
        }
      } catch (err) {
        setError(t('zones.loadZoneFailed'));
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [zoneId, t]);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.matchMedia('(max-width: 768px)').matches);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    const checkPermission = async () => {
      if (!('permissions' in navigator)) return;
      try {
        const status = await (navigator as any).permissions.query({ name: 'geolocation' as PermissionName });
        setGpsPermission(status.state);
        status.onchange = () => setGpsPermission(status.state);
      } catch { /* noop */ }
    };
    checkPermission();
  }, []);

  const handleMarkerDragEnd = (index: number, latLng: any) => {
    const copy = [...coordinates];
    copy[index].latitude = latLng.lat.toFixed(6);
    copy[index].longitude = latLng.lng.toFixed(6);
    setCoordinates(copy);
    setAreaM2(calculateAreaFromCoordinates(copy));
  };

  const handleAddCoordinateFromMap = (lat: number, lng: number) => {
    const tempId = `temp-${Date.now()}`;
    const newCoords = [...coordinates, { latitude: lat.toFixed(6), longitude: lng.toFixed(6), order: coordinates.length + 1, tempId }];
    setCoordinates(newCoords);
    setAreaM2(calculateAreaFromCoordinates(newCoords));
  };

  const handleRemoveCoordinate = (index: number) => {
    const newCoords = coordinates.filter((_, i) => i !== index).map((c, i) => ({ ...c, order: i + 1 }));
    setCoordinates(newCoords);
    setAreaM2(calculateAreaFromCoordinates(newCoords));
  };

  const handleCoordinateChange = (index: number, field: 'latitude' | 'longitude', value: string) => {
    const copy = [...coordinates];
    copy[index][field] = value;
    setCoordinates(copy);
    setAreaM2(calculateAreaFromCoordinates(copy));
  };

  const parseBulkCoordinates = () => {
    const lines = coordinateText.trim().split('\n');
    const parsed: CoordinateInput[] = lines.map((line, idx) => {
      const parts = line.split(/[,;\s]+/).filter(Boolean);
      return { latitude: parts[0] || '', longitude: parts[1] || '', order: idx + 1 };
    }).filter((p) => p.latitude && p.longitude);
    if (parsed.length) {
      setCoordinates(parsed);
      setCoordinateText('');
      setAreaM2(calculateAreaFromCoordinates(parsed));
    }
  };

  const gpsFixGood = gpsAccuracy !== null && gpsAccuracy <= 20;

  useEffect(() => {
    if (!liveMode || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition((position) => {
      const { latitude, longitude, accuracy } = position.coords;
      setCurrentLocation([latitude, longitude]);
      setGpsAccuracy(accuracy || null);
      setGpsPermission('granted');
    }, () => setGpsPermission('denied'), { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [liveMode]);

  const handleAddCurrentPosition = () => {
    if (!currentLocation || !gpsFixGood) return;
    const [lat, lng] = currentLocation;
    const duplicate = coordinates.some((c) => haversineMeters(lat, lng, parseFloat(c.latitude), parseFloat(c.longitude)) < 2);
    if (duplicate) return;
    const tempId = `temp-${Date.now()}`;
    const newCoords = [...coordinates, { latitude: lat.toFixed(6), longitude: lng.toFixed(6), order: coordinates.length + 1, tempId }];
    setCoordinates(newCoords);
    setAreaM2(calculateAreaFromCoordinates(newCoords));
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (!zoneId) throw new Error(t('zones.zoneIdMissing'));
      const parsedCoordinates = coordinates.map((coord) => {
        const lat = parseDMSCoordinate(coord.latitude);
        const lon = parseDMSCoordinate(coord.longitude);
        if (lat === null || lon === null) throw new Error(`${t('messages.invalidCoordinate')}: ${coord.latitude}, ${coord.longitude}`);
        return { latitude: lat, longitude: lon, order: coord.order };
      });
      if (parsedCoordinates.length < 3) throw new Error(t('messages.minimumCoordinates'));

      await zonesAPI.update(parseInt(zoneId), { name: name.trim(), description: description.trim() });

      const existing = await zonesAPI.listCoordinates(parseInt(zoneId));
      for (const c of existing.data) await zonesAPI.deleteCoordinate(c.id);

      for (let i = 0; i < parsedCoordinates.length; i++) {
        const coord = parsedCoordinates[i];
        await zonesAPI.addCoordinate(parseInt(zoneId), { latitude: coord.latitude, longitude: coord.longitude, order: i + 1 });
      }

      const updated = await zonesAPI.get(parseInt(zoneId));
      if (updated?.data?.area_m2 !== undefined) setAreaM2(updated.data.area_m2);
      navigate(collectionId ? `/collections/${collectionId}` : '/collections');
    } catch (err: any) {
      setError(err.message || err.response?.data?.detail || t('zones.updateFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => navigate(collectionId ? `/collections/${collectionId}` : '/collections');

  if (loading) return <div className="page-container"><p>{t('zones.loadingZone')}</p></div>;

  const polygonCoords = coordinates.filter(c => c.latitude && c.longitude).map(c => [parseFloat(c.latitude), parseFloat(c.longitude)] as [number, number]);

  return (
    <div className="create-zone-container">
      <button onClick={() => navigate(collectionId ? `/collections/${collectionId}` : '/collections')} className="back-button">{t('zones.back')}</button>
      <h1>{t('zones.editZoneTitle')}</h1>
      {error && <div className="error-message">{error}</div>}

      <form onSubmit={handleSave} className="create-zone-form">
        <div className="form-group">
          <label>{t('zones.formNameLabel')}</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>

        <div className="form-group">
          <label>{t('zones.description')}</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </div>

        <div className="form-group">
          <label>{t('zones.interactiveMap')} ({t('zones.dragMarkers')})</label>
          <button type="button" onClick={() => setShowMapModal(true)} className="secondary-button" style={{ marginBottom: '10px' }}>{t('zones.showMap')}</button>
        </div>

        <div className="form-group">
          <label>{t('zones.bulkImportLabel')}</label>
          <textarea value={coordinateText} onChange={(e) => setCoordinateText(e.target.value)} placeholder={t('zones.bulkImportPlaceholder')} rows={4} />
          <button type="button" onClick={parseBulkCoordinates} className="secondary-button">{t('zones.parseCoordinates')}</button>
        </div>

        <div className="form-group">
          <label>{t('zones.coordinatesLabel')}</label>
          <div className="coordinates-list">
            {coordinates.map((coord, index) => (
              <div key={coord.tempId || coord.id || index} className="coordinate-row">
                <input type="text" placeholder={t('zones.latitudePlaceholder')} value={coord.latitude} onChange={(e) => handleCoordinateChange(index, 'latitude', e.target.value)} required />
                <input type="text" placeholder={t('zones.longitudePlaceholder')} value={coord.longitude} onChange={(e) => handleCoordinateChange(index, 'longitude', e.target.value)} required />
                {coordinates.length > 3 && (<button type="button" onClick={() => handleRemoveCoordinate(index)} className="delete-button">{t('zones.delete')}</button>)}
              </div>
            ))}
          </div>
        </div>

        <button type="submit" disabled={saving} className="primary-button">{saving ? t('messages.saving') : t('zones.saveChanges')}</button>
        <button type="button" onClick={handleCancel} className="secondary-button" style={{ marginLeft: 8 }}>{t('common.cancel')}</button>
      </form>

      {showMapModal && (
        <div className="map-modal-overlay" onClick={() => setShowMapModal(false)}>
          <div className="map-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="map-modal-header">
              <h2>{t('zones.interactiveMap')}</h2>
              <div style={{ display: 'flex', gap: '8px' }}>
                {isMobile && (<button type="button" className={`live-toggle-button ${liveMode ? 'active' : ''}`} onClick={() => setLiveMode((p) => !p)}><span className="live-dot" /> 📡 {t('zones.live')}</button>)}
                <button type="button" className="map-modal-close" onClick={() => { setShowMapModal(false); setLiveMode(false); }}>{t('common.close')}</button>
              </div>
            </div>
            <p className="map-modal-hint">{t('zones.mapClickHint')}</p>
            <div className="map-modal-body">
              <MapContainer center={initialCenter} zoom={initialZoom} className="map-container">
                {isSatelliteView ? (
                  <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" attribution="&copy; Esri" />
                ) : (
                  <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
                )}
                <MapClickHandler onMapClick={handleAddCoordinateFromMap} />
                <FollowLivePosition position={currentLocation} enabled={false} />
                <FitCoordinateBounds coords={polygonCoords} enabled={!currentLocation} />

                {polygonCoords.length >= 3 && <Polygon positions={polygonCoords} color="red" weight={2} opacity={0.7} fillOpacity={0.2} />}

                {coordinates.map((coord, idx) => {
                  const lat = parseFloat(coord.latitude);
                  const lng = parseFloat(coord.longitude);
                  if (isNaN(lat) || isNaN(lng)) return null;
                  return (
                    <Marker key={coord.id || coord.tempId || idx} position={[lat, lng]} draggable={true} eventHandlers={{ dragend: (e) => handleMarkerDragEnd(idx, e.target.getLatLng()), click: () => setMarkerToDelete(idx) }}>
                      <Popup>{t('zones.point', { index: idx + 1 })}: {lat.toFixed(6)}°, {lng.toFixed(6)}°</Popup>
                    </Marker>
                  );
                })}

                {currentLocation && gpsAccuracy !== null && <Circle center={currentLocation} radius={Math.max(gpsAccuracy, 8)} pathOptions={{ color: '#1a73e8', fillColor: '#1a73e8', fillOpacity: 0.15, weight: 1 }} />}
                {currentLocation && <Marker position={currentLocation} icon={CurrentLocationIcon()} interactive={false} />}

                {areaM2 && polygonCoords.length >= 3 && (() => {
                  const centLat = polygonCoords.reduce((a, c) => a + c[0], 0) / polygonCoords.length;
                  const centLng = polygonCoords.reduce((a, c) => a + c[1], 0) / polygonCoords.length;
                  return <Marker position={[centLat, centLng]} icon={AreaLabelIcon(areaM2)} interactive={false} />;
                })()}
              </MapContainer>
              <button type="button" className="map-toggle-button" onClick={() => setIsSatelliteView((p) => !p)}>{isSatelliteView ? t('map.mapView') : t('map.satelliteView')}</button>
            </div>
            {areaM2 && <div className="map-info"><p><strong>{t('zones.previewArea')}:</strong> {(areaM2 / 10000).toFixed(2)} ha ({(areaM2 / 4046.86).toFixed(2)} ac)</p></div>}
          </div>
        </div>
      )}

      {showMapModal && liveMode && isMobile && (
        <div className="live-map-overlay">
          <div className="live-map-header">
            <button type="button" className="map-modal-close" onClick={() => setLiveMode(false)}>{t('zones.back')}</button>
            <span className="live-title"><span className="live-dot active" /> 📡 {t('zones.live')}</span>
          </div>
          <div className="live-map-body">
            <MapContainer center={initialCenter} zoom={initialZoom} className="map-container">
              {isSatelliteView ? (
                <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" attribution="&copy; Esri" />
              ) : (
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
              )}
              <MapClickHandler onMapClick={handleAddCoordinateFromMap} />
              <FollowLivePosition position={currentLocation} enabled={liveMode} />
              <FitCoordinateBounds coords={polygonCoords} enabled={!currentLocation} />
              {polygonCoords.length >= 3 && <Polygon positions={polygonCoords} color="red" weight={2} opacity={0.7} fillOpacity={0.2} />}
              {coordinates.map((coord, idx) => {
                const lat = parseFloat(coord.latitude);
                const lng = parseFloat(coord.longitude);
                if (isNaN(lat) || isNaN(lng)) return null;
                return <Marker key={coord.id || coord.tempId || idx} position={[lat, lng]} draggable={true} eventHandlers={{ dragend: (e) => handleMarkerDragEnd(idx, e.target.getLatLng()), click: () => setMarkerToDelete(idx) }} />;
              })}
              {currentLocation && gpsAccuracy !== null && <Circle center={currentLocation} radius={Math.max(gpsAccuracy, 8)} pathOptions={{ color: '#1a73e8', fillColor: '#1a73e8', fillOpacity: 0.15, weight: 1 }} />}
              {currentLocation && <Marker position={currentLocation} icon={CurrentLocationIcon()} interactive={false} />}
            </MapContainer>
            {gpsPermission === 'denied' && <div className="gps-warning-overlay">⚠️ {t('zones.gpsDeniedHint')}</div>}
            <button type="button" className="live-add-button" onClick={handleAddCurrentPosition} disabled={gpsPermission === 'denied' || !gpsFixGood}>{t('zones.addCurrentPosition')}</button>
          </div>
        </div>
      )}

      {markerToDelete !== null && (
        <div className="point-delete-modal-overlay" onClick={() => setMarkerToDelete(null)}>
          <div className="point-delete-modal" onClick={(e) => e.stopPropagation()}>
            <p>{t('zones.confirmDeleteCoordinate')}</p>
            <div className="point-delete-actions">
              <button type="button" className="delete-button" onClick={() => { handleRemoveCoordinate(markerToDelete); setMarkerToDelete(null); }}>{t('zones.delete')}</button>
              <button type="button" className="secondary-button" onClick={() => setMarkerToDelete(null)}>{t('common.cancel')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EditZonePage;
