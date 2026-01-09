import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from './LanguageSwitcher';
import '../styles/Header.css';

export const Header: React.FC = () => {
  const { logout } = useAuth();
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    // Load language preference from localStorage
    const savedLanguage = localStorage.getItem('language');
    if (savedLanguage) {
      // Language will be loaded by i18n if saved
    }
  }, []);

  return (
    <header className="app-header">
      <div className="header-content">
        <h1 className="header-title">{t('navigation.appTitle')}</h1>
        <div className="header-actions">
          <LanguageSwitcher />
          <button onClick={logout} className="logout-button">
            {t('navigation.logout')}
          </button>
          <div className="mobile-actions">
            <LanguageSwitcher compact />
            <button
              type="button"
              className="menu-button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={t('navigation.moreActions')}
            >
              ⋯
            </button>
            {menuOpen && (
              <div className="mobile-menu">
                <button
                  type="button"
                  className="mobile-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    logout();
                  }}
                >
                  {t('navigation.logout')}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
