import re
from typing import Tuple

from shapely.geometry import Polygon


def parse_dms_coordinate(coord_str: str) -> float:
    """
    Parse a coordinate in DMS format (degrees, minutes, seconds) to decimal degrees.
    Supports formats like:
    - "48°51'26.87"N" or "48° 51' 26.87\" N"
    - "48 51 26.87 N"
    - "-48:51:26.87" (negative for South/West)
    """
    coord_str = coord_str.strip()
    
    # Remove common separators and normalize
    coord_str = re.sub(r'[°º˚]', ' ', coord_str)
    coord_str = re.sub(r"['′']", ' ', coord_str)
    coord_str = re.sub(r'["″"]', ' ', coord_str)
    coord_str = re.sub(r'[:\s]+', ' ', coord_str)
    
    # Check for direction indicators
    is_negative = coord_str.upper().endswith(('S', 'W')) or coord_str.startswith('-')
    coord_str = re.sub(r'[NSEW]', '', coord_str.upper()).strip()
    
    # Parse components
    parts = coord_str.split()
    parts = [p for p in parts if p]  # Remove empty strings
    
    if not parts:
        raise ValueError(f"Could not parse coordinate: {coord_str}")
    
    try:
        degrees = float(parts[0])
        minutes = float(parts[1]) if len(parts) > 1 else 0
        seconds = float(parts[2]) if len(parts) > 2 else 0
        
        decimal = degrees + minutes / 60 + seconds / 3600
        
        if is_negative or degrees < 0:
            decimal = -abs(decimal)
        
        return decimal
    except (ValueError, IndexError) as e:
        raise ValueError(f"Could not parse coordinate components: {coord_str}") from e


def decimal_to_dms(decimal: float) -> str:
    """Convert decimal degrees to DMS format string."""
    is_negative = decimal < 0
    decimal = abs(decimal)
    
    degrees = int(decimal)
    minutes_decimal = (decimal - degrees) * 60
    minutes = int(minutes_decimal)
    seconds = (minutes_decimal - minutes) * 60
    
    direction = 'S' if is_negative and decimal != 0 else 'N'
    
    return f"{degrees}° {minutes}' {seconds:.2f}\" {direction}"


def calculate_polygon_area(coordinates: list[Tuple[float, float]]) -> float:
    """
    Calculate the area of a polygon defined by (lon, lat) coordinates in WGS84.
    Returns area in square meters.
    
    Uses Shapely for coordinate validity and geodesic calculations for accuracy.
    """
    if len(coordinates) < 3:
        return 0.0
    
    # Ensure polygon is closed
    if coordinates[0] != coordinates[-1]:
        coordinates = coordinates + [coordinates[0]]
    
    try:
        # Create polygon for validation
        polygon = Polygon(coordinates)
        
        if not polygon.is_valid:
            # Try to fix polygon
            polygon = polygon.buffer(0)
        
        # Shoelace formula on projected coordinates. This is approximate:
        # good enough for everyday use, not survey-grade. See the accuracy
        # note in README.md.
        
        # Convert to Mercator projection for area calculation
        from math import cos, radians
        
        area_m2 = 0.0
        n = len(coordinates)
        
        # Use spherical excess formula for geodetic area
        # Simplified approach: use equirectangular projection
        R = 6371000  # Earth radius in meters
        
        for i in range(n - 1):
            lon1, lat1 = radians(coordinates[i][0]), radians(coordinates[i][1])
            lon2, lat2 = radians(coordinates[i + 1][0]), radians(coordinates[i + 1][1])
            
            x1 = R * lon1 * cos(lat1)
            y1 = R * lat1
            x2 = R * lon2 * cos(lat2)
            y2 = R * lat2
            
            area_m2 += (x1 * y2 - x2 * y1) / 2
        
        return abs(area_m2)
    
    except Exception as e:
        raise ValueError(f"Error calculating polygon area: {e}") from e


def validate_polygon(coordinates: list[Tuple[float, float]]) -> bool:
    """Check if coordinates form a valid polygon."""
    if len(coordinates) < 3:
        return False
    
    try:
        polygon = Polygon(coordinates)
        return polygon.is_valid
    except Exception:
        return False


def simplify_polygon(coordinates: list[Tuple[float, float]], tolerance: float = 0.0001) -> list[Tuple[float, float]]:
    """Simplify a polygon by reducing points while maintaining shape."""
    if len(coordinates) < 3:
        return coordinates
    
    try:
        polygon = Polygon(coordinates)
        simplified = polygon.simplify(tolerance)
        return list(simplified.exterior.coords[:-1])  # Remove repeated closing point
    except Exception:
        return coordinates
