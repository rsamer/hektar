import React from 'react';
import { useTranslation } from 'react-i18next';
import '../styles/Header.css';

interface LanguageSwitcherProps {
  compact?: boolean;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ compact = false }) => {
  const { i18n } = useTranslation();

  const toggleLanguage = () => {
    const newLanguage = i18n.language === 'de' ? 'en' : 'de';
    i18n.changeLanguage(newLanguage);
    localStorage.setItem('language', newLanguage);
  };

  return (
    <button
      onClick={toggleLanguage}
      className={`language-switcher ${compact ? 'compact' : ''}`}
      title={i18n.language === 'de' ? 'English' : 'Deutsch'}
    >
      {i18n.language === 'de' ? '🇬🇧 EN' : '🇩🇪 DE'}
    </button>
  );
};
