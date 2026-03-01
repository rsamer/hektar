import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from './contexts/AuthContext';
import { setToken } from './utils/api';
import { LoginPage } from './pages/LoginPage';
import { CollectionsPage } from './pages/CollectionsPage';
import { ZonesPage } from './pages/ZonesPage';
import { CreateZonePage } from './pages/CreateZonePage';
import { EditCollectionPage } from './pages/EditCollectionPage';
import { EditZonePage } from './pages/EditZonePage';
import { Header } from './components/Header';
import './App.css';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { token } = useAuth();
  return token ? <>{children}</> : <Navigate to="/" replace />;
};

const App: React.FC = () => {
  const { token } = useAuth();
  const { i18n } = useTranslation();

  useEffect(() => {
    if (token) {
      setToken(token);
    }
  }, [token]);

  // Load language preference from localStorage
  useEffect(() => {
    const savedLanguage = localStorage.getItem('language');
    if (savedLanguage && i18n.language !== savedLanguage) {
      i18n.changeLanguage(savedLanguage);
    }
  }, [i18n]);

  // Save language preference to localStorage when it changes
  useEffect(() => {
    const handleLanguageChanged = () => {
      localStorage.setItem('language', i18n.language);
    };
    i18n.on('languageChanged', handleLanguageChanged);
    return () => {
      i18n.off('languageChanged', handleLanguageChanged);
    };
  }, [i18n]);

  return (
    <Router>
      {token && <Header />}
      <Routes>
        <Route path="/" element={token ? <Navigate to="/collections" /> : <LoginPage />} />
        <Route
          path="/collections"
          element={
            <ProtectedRoute>
              <CollectionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/collections/:collectionId"
          element={
            <ProtectedRoute>
              <ZonesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/collections/:collectionId/create-zone"
          element={
            <ProtectedRoute>
              <CreateZonePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/collections/edit/:collectionId"
          element={
            <ProtectedRoute>
              <EditCollectionPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/zones/edit/:zoneId"
          element={
            <ProtectedRoute>
              <EditZonePage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </Router>
  );
};

export default App;
