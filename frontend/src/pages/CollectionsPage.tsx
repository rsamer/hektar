import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { collectionsAPI } from '../utils/api';
import { CollectionMapPreview } from '../components/CollectionMapPreview';
import '../styles/CollectionsPage.css';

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

interface Collection {
  id: number;
  name: string;
  description?: string;
  zones: Zone[];
}

export const CollectionsPage: React.FC = () => {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { t } = useTranslation();

  useEffect(() => {
    fetchCollections();
  }, []);

  const fetchCollections = async () => {
    try {
      const response = await collectionsAPI.list();
      setCollections(response.data);
    } catch (err: any) {
      setError(err.response?.data?.detail || t('collections.loadFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await collectionsAPI.create({ name, description });
      setName('');
      setDescription('');
      setShowCreateForm(false);
      await fetchCollections();
    } catch (err: any) {
      setError(err.response?.data?.detail || t('collections.createFailed'));
    }
  };

  const handleDelete = async (id: number) => {
    if (window.confirm(t('collections.confirmDelete'))) {
      try {
        await collectionsAPI.delete(id);
        await fetchCollections();
      } catch (err: any) {
        setError(err.response?.data?.detail || t('collections.deleteFailed'));
      }
    }
  };

  const calculateTotalArea = (zones: Zone[]): number => {
    return zones.reduce((sum, zone) => sum + (zone.area_m2 || 0), 0);
  };

  const formatArea = (m2: number): string => {
    if (m2 === 0) return t('collections.noZones');
    const hectares = m2 / 10000;
    const acres = m2 / 4046.86;
    return `${hectares.toFixed(2)} ha (${acres.toFixed(2)} ac)`;
  };

  if (loading) return <div>{t('messages.loading')}</div>;

  return (
    <div className="collections-container">
      <div className="collections-header">
        <h1>{t('collections.title')}</h1>
        <button
          className="create-button"
          onClick={() => setShowCreateForm(true)}
        >
          + {t('collections.createNew')}
        </button>
      </div>

      {error && <div className="error-message">{error}</div>}

      {showCreateForm && (
        <div className="modal-overlay" onClick={() => setShowCreateForm(false)}>
          <form className="create-form modal-form" onSubmit={handleCreate} onClick={(e) => e.stopPropagation()}>
            <h2>{t('collections.createNew')}</h2>
            <input
              type="text"
              placeholder={t('collections.name')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <textarea
              placeholder={t('collections.description')}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <div className="modal-actions">
              <button type="submit">{t('collections.create')}</button>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="cancel"
              >
                {t('common.cancel')}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="collections-grid">
        {collections.map((collection) => (
          <div key={collection.id} className="collection-card">
            <h2>{collection.name}</h2>
            {collection.description && <p className="description">{collection.description}</p>}
            
            <div className="map-preview">
              <CollectionMapPreview zones={collection.zones || []} />
            </div>

            <div className="collection-stats">
              <div className="stat-item">
                <span className="stat-label">{t('zones.title')}</span>
                <span className="stat-value">{collection.zones?.length || 0}</span>
              </div>
              <div className="stat-item">
                <span className="stat-label">{t('collections.totalArea')}</span>
                <span className="stat-value">{formatArea(calculateTotalArea(collection.zones || []))}</span>
              </div>
            </div>

            <div className="card-actions">
              <button
                onClick={() => navigate(`/collections/${collection.id}`)}
                className="view-button"
              >
                {t('collections.viewZones')}
              </button>
              <button
                onClick={() => navigate(`/collections/edit/${collection.id}`)}
                className="edit-button"
              >
                {t('collections.edit')}
              </button>
              <button
                onClick={() => handleDelete(collection.id)}
                className="delete-button"
              >
                {t('collections.delete')}
              </button>
            </div>
          </div>
        ))}
      </div>

      {collections.length === 0 && (
        <div className="empty-state">
          <p>{t('collections.emptyState')}</p>
        </div>
      )}
    </div>
  );
};
