import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Polygon, useMap } from 'react-leaflet';
import { LatLngBounds } from 'leaflet';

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

interface CollectionMapPreviewProps {
  zones: Zone[];
}

const FitBounds: React.FC<{ bounds: LatLngBounds | null }> = ({ bounds }) => {
  const map = useMap();
  useEffect(() => {
    if (bounds && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [20, 20] });
    }
  }, [bounds, map]);
  return null;
};

export const CollectionMapPreview: React.FC<CollectionMapPreviewProps> = ({ zones }) => {
  const [bounds, setBounds] = useState<LatLngBounds | null>(null);

  useEffect(() => {
    if (zones && zones.length > 0) {
      const allCoords = zones.flatMap(z => z.coordinates);
      if (allCoords.length > 0) {
        const lats = allCoords.map((c) => c.latitude);
        const lngs = allCoords.map((c) => c.longitude);
        const minLat = Math.min(...lats);
        const maxLat = Math.max(...lats);
        const minLng = Math.min(...lngs);
        const maxLng = Math.max(...lngs);
        
        if (minLat !== maxLat && minLng !== maxLng) {
          const newBounds = new LatLngBounds(
            [[minLat, minLng], [maxLat, maxLng]]
          );
          setBounds(newBounds);
        }
      }
    }
  }, [zones]);

  return (
    <div style={{ width: '100%', height: '200px', borderRadius: '4px', overflow: 'hidden' }}>
      <MapContainer center={[20, 0]} zoom={2} style={{ width: '100%', height: '100%' }}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
        />
        
        {zones.map((zone) => {
          const polygonCoords = zone.coordinates
            .sort((a, b) => a.order - b.order)
            .map((c) => [c.latitude, c.longitude] as [number, number]);

          return (
            polygonCoords.length >= 3 && (
              <Polygon
                key={zone.id}
                positions={polygonCoords}
                color="blue"
                weight={1.5}
                opacity={0.6}
                fillOpacity={0.1}
              />
            )
          );
        })}

        <FitBounds bounds={bounds} />
      </MapContainer>
    </div>
  );
};
