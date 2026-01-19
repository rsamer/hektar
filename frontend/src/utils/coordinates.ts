export const parseDMSCoordinate = (coordStr: string): number | null => {
  try {
    coordStr = coordStr.trim();
    
    // Check for decimal format
    const decimalMatch = coordStr.match(/^-?\d+\.?\d*$/);
    if (decimalMatch) {
      const value = parseFloat(coordStr);
      if (value >= -180 && value <= 180) {
        return value;
      }
    }
    
    // Replace common separators
    let normalized = coordStr
      .replace(/[°º˚]/g, ' ')
      .replace(/[′']/g, ' ')
      .replace(/[″"]/g, ' ')
      .replace(/[:\s]+/g, ' ');
    
    // Check for direction indicators
    const isNeg = /[SW]/.test(normalized.toUpperCase()) || coordStr.startsWith('-');
    normalized = normalized.replace(/[NSEW]/gi, '').trim();
    
    const parts = normalized.split(/\s+/).filter(p => p);
    
    if (parts.length === 0) return null;
    
    const degrees = parseFloat(parts[0]);
    const minutes = parts.length > 1 ? parseFloat(parts[1]) : 0;
    const seconds = parts.length > 2 ? parseFloat(parts[2]) : 0;
    
    let decimal = degrees + minutes / 60 + seconds / 3600;
    
    if (isNeg) {
      decimal = -Math.abs(decimal);
    }
    
    return decimal;
  } catch {
    return null;
  }
};

export const decimalToDMS = (decimal: number): string => {
  const isNeg = decimal < 0;
  const absDecimal = Math.abs(decimal);
  
  const degrees = Math.floor(absDecimal);
  const minutesDecimal = (absDecimal - degrees) * 60;
  const minutes = Math.floor(minutesDecimal);
  const seconds = (minutesDecimal - minutes) * 60;
  
  return `${isNeg ? '-' : ''}${degrees}° ${minutes}' ${seconds.toFixed(2)}"`;
};

export const formatSquareMeters = (m2: number | null): string => {
  if (!m2) return 'N/A';
  
  const hectares = m2 / 10000;
  const acres = m2 / 4046.86;
  
  if (m2 < 1000000) {
    return `${m2.toLocaleString('en-US', { maximumFractionDigits: 0 })} m² (${hectares.toFixed(2)} ha / ${acres.toFixed(2)} acres)`;
  }
  
  const km2 = m2 / 1000000;
  return `${km2.toFixed(2)} km²`;
};
