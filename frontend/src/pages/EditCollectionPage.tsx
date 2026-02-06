import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { collectionsAPI } from '../utils/api';
import '../styles/CollectionsPage.css';

export const EditCollectionPage: React.FC = () => {
  const { collectionId } = useParams<{ collectionId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchCollection = async () => {
      try {
        if (!collectionId) throw new Error(t('collections.collectionIdMissing'));
        const response = await collectionsAPI.get(parseInt(collectionId));
        setName(response.data.name);
        setDescription(response.data.description || '');
        setLoading(false);
      } catch (err) {
        setError(t('collections.loadFailed'));
        setLoading(false);
      }
    };

    fetchCollection();
  }, [collectionId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');

    try {
      if (!collectionId) throw new Error(t('collections.collectionIdMissing'));
      if (!name.trim()) {
        setError(t('collections.nameRequired'));
        setSaving(false);
        return;
      }

      await collectionsAPI.update(parseInt(collectionId), {
        name: name.trim(),
        description: description.trim(),
      });

      navigate('/collections');
    } catch (err: any) {
      setError(err.response?.data?.detail || t('collections.updateFailed'));
      setSaving(false);
    }
  };

  const handleCancel = () => {
    navigate('/collections');
  };

  if (loading) return <div className="page-container"><p>{t('collections.loadingCollection')}</p></div>;

  return (
    <div className="page-container">
      <h1>{t('collections.editCollection')}</h1>
      {error && <div className="error-message">{error}</div>}
      
      <form onSubmit={handleSave}>
        <div className="form-group">
          <label htmlFor="name">{t('collections.formNameLabel')}</label>
          <input
            id="name"
            type="text"
            placeholder={t('collections.namePlaceholder')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="description">{t('collections.description')}</label>
          <textarea
            id="description"
            placeholder={t('collections.descriptionPlaceholder')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
          />
        </div>

        <div className="form-actions">
          <button type="submit" disabled={saving}>
            {saving ? t('messages.saving') : t('collections.saveChanges')}
          </button>
          <button type="button" onClick={handleCancel} disabled={saving}>
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
};
