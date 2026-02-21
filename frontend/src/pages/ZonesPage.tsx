import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { collectionsAPI, zonesAPI } from '../utils/api';
import { MapView } from '../components/MapView';
import '../styles/ZonesPage.css';

interface Zone {
  id: number;
  name: string;
  description?: string;
  collection_id: number;
  area_m2?: number;
  coordinates: Array<{ id: number; longitude: number; latitude: number; order: number }>;
}

interface Collection {
  id: number;
  name: string;
  zones: Zone[];
}

export const ZonesPage: React.FC = () => {
  const { collectionId } = useParams<{ collectionId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [collection, setCollection] = useState<Collection | null>(null);
  const [zones, setZones] = useState<Zone[]>([]);
  const [selectedZone, setSelectedZone] = useState<Zone | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchStartY, setTouchStartY] = useState<number | null>(null);

  useEffect(() => {
    fetchCollection();
  }, [collectionId]);

  const fetchCollection = async () => {
    try {
      const response = await collectionsAPI.get(Number(collectionId));
      setCollection(response.data);
      setZones(response.data.zones || []);
    } catch (err: any) {
      setError(err.response?.data?.detail || t('collections.loadFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    setTouchStartX(touch.clientX);
    setTouchStartY(touch.clientY);
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX === null || touchStartY === null) return;

    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - touchStartX;
    const deltaY = Math.abs(touch.clientY - touchStartY);

    if (touchStartX < 24 && deltaX > 80 && deltaY < 50) {
      navigate('/collections');
    }

    setTouchStartX(null);
    setTouchStartY(null);
  };

  if (loading) return <div>{t('messages.loading')}</div>;
  if (error) return <div className="error">{error}</div>;
  if (!collection) return <div>{t('collections.notFound')}</div>;

  return (
    <div className="zones-container" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
      <div className="zones-header">
        <button onClick={() => navigate('/collections')} className="back-button">
          {t('zones.back')}
        </button>
        <h1>{collection.name}</h1>
        <button
          onClick={() => navigate(`/collections/${collectionId}/create-zone`)}
          className="create-button zone-create-button"
          aria-label={t('zones.createNew')}
        >
          <span className="create-zone-symbol">+</span>
          <span className="create-zone-text">{t('zones.createNew')}</span>
        </button>
      </div>

      <div className="zones-content">
        <div className="zones-sidebar">
          <h2>{t('zones.title')}</h2>
          <ul>
            {zones.map((zone) => (
              <li
                key={zone.id}
                className={selectedZone?.id === zone.id ? 'active' : ''}
                onClick={() => setSelectedZone(zone)}
              >
                <span className="zone-name">{zone.name}</span>
                {zone.area_m2 && (
                  <span className="zone-area">
                    {(zone.area_m2 / 10000).toFixed(2)} ha
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div className="zones-main">
          {selectedZone ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h2>{selectedZone.name}</h2>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button 
                    onClick={() => navigate(`/zones/edit/${selectedZone.id}`)}
                    className="edit-button"
                    style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}
                  >
                    {t('zones.edit')}
                  </button>
                  <button 
                    onClick={async () => {
                      if (window.confirm(t('zones.confirmDelete'))) {
                        try {
                          await zonesAPI.delete(selectedZone.id);
                          await fetchCollection();
                          setSelectedZone(null);
                        } catch (err: any) {
                          setError(err.response?.data?.detail || t('zones.deleteFailed'));
                        }
                      }
                    }}
                    className="delete-button"
                    style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}
                  >
                    {t('zones.delete')}
                  </button>
                </div>
              </div>
              {selectedZone.description && (
                <p className="description">{selectedZone.description}</p>
              )}
              
              <MapView zone={selectedZone} collectionId={Number(collectionId)} />
              
              <div className="zone-details">
                <h3>{t('zones.area')}</h3>
                <p>{selectedZone.area_m2 ? `${(selectedZone.area_m2 / 10000).toFixed(2)} ${t('zones.hectares')}` : t('common.notAvailable')}</p>
                <p>{t('zones.coordinates')}: {selectedZone.coordinates.length}</p>
              </div>
            </>
          ) : (
            <div className="no-selection">{t('zones.selectZone')}</div>
          )}
        </div>
      </div>
    </div>
  );
};
