from typing import List

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.geodesy import calculate_polygon_area
from app.core.security import decode_token
from app.models.models import Collection, Coordinate, User, Zone
from app.schemas.schemas import (
    CollectionCreate,
    CollectionResponse,
    CollectionUpdate,
    CoordinateCreate,
    CoordinateResponse,
    CoordinateUpdate,
    ZoneCreate,
    ZoneResponse,
    ZoneUpdate,
)

router = APIRouter(prefix="/api", tags=["collections"])


def get_current_user_from_header(authorization: str = Header(None), db: Session = Depends(get_db)) -> User:
    """Extract and validate user from Authorization header."""
    if not authorization:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing authorization header")
    
    try:
        token = authorization.replace("Bearer ", "")
        email = decode_token(token)
        if not email:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
        
        user = db.query(User).filter(User.email == email).first()
        if not user:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
        return user
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token"
        ) from exc


# ============= Collection Endpoints =============

@router.post("/collections", response_model=CollectionResponse)
def create_collection(
    collection: CollectionCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user_from_header)
):
    """Create a new collection."""
    # Check for duplicate name
    existing = db.query(Collection).filter(
        Collection.user_id == user.id,
        Collection.name == collection.name
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Collection name already exists"
        )
    
    db_collection = Collection(
        name=collection.name,
        description=collection.description,
        user_id=user.id
    )
    db.add(db_collection)
    db.commit()
    db.refresh(db_collection)
    return db_collection


@router.get("/collections", response_model=List[CollectionResponse])
def list_collections(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user_from_header)
):
    """List all collections for the current user."""
    collections = db.query(Collection).filter(Collection.user_id == user.id).all()
    return collections


@router.get("/collections/{collection_id}", response_model=CollectionResponse)
def get_collection(
    collection_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user_from_header)
):
    """Get a specific collection."""
    collection = db.query(Collection).filter(Collection.id == collection_id).first()
    if not collection or collection.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    
    return collection


@router.put("/collections/{collection_id}", response_model=CollectionResponse)
def update_collection(
    collection_id: int,
    collection_update: CollectionUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user_from_header)
):
    """Update a collection."""
    db_collection = db.query(Collection).filter(Collection.id == collection_id).first()
    if not db_collection or db_collection.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    
    if collection_update.name:
        db_collection.name = collection_update.name
    if collection_update.description is not None:
        db_collection.description = collection_update.description
    
    db.commit()
    db.refresh(db_collection)
    return db_collection


@router.delete("/collections/{collection_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_collection(
    collection_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user_from_header)
):
    """Delete a collection and all its zones."""
    db_collection = db.query(Collection).filter(Collection.id == collection_id).first()
    if not db_collection or db_collection.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    
    db.delete(db_collection)
    db.commit()


# ============= Zone Endpoints =============

@router.post("/zones", response_model=ZoneResponse)
def create_zone(
    zone: ZoneCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user_from_header)
):
    """Create a new zone with coordinates."""
    # Verify collection exists and belongs to user
    collection = db.query(Collection).filter(Collection.id == zone.collection_id).first()
    if not collection or collection.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    
    db_zone = Zone(
        name=zone.name,
        description=zone.description,
        collection_id=zone.collection_id,
        user_id=user.id
    )
    
    # Add coordinates and calculate area
    if zone.coordinates:
        coords_list = [(c.longitude, c.latitude) for c in sorted(zone.coordinates, key=lambda x: x.order)]
        
        for coord in zone.coordinates:
            db_coord = Coordinate(
                longitude=coord.longitude,
                latitude=coord.latitude,
                zone_id=db_zone.id if db_zone.id else None,
                order=coord.order
            )
            db_zone.coordinates.append(db_coord)
        
        # Calculate area
        try:
            db_zone.area_m2 = calculate_polygon_area(coords_list)
        except Exception:
            db_zone.area_m2 = None
    
    db.add(db_zone)
    db.commit()
    db.refresh(db_zone)
    return db_zone


@router.get("/zones/{zone_id}", response_model=ZoneResponse)
def get_zone(
    zone_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user_from_header)
):
    """Get a specific zone."""
    zone = db.query(Zone).filter(Zone.id == zone_id).first()
    if not zone or zone.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    
    return zone


@router.put("/zones/{zone_id}", response_model=ZoneResponse)
def update_zone(
    zone_id: int,
    zone_update: ZoneUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user_from_header)
):
    """Update a zone."""
    db_zone = db.query(Zone).filter(Zone.id == zone_id).first()
    if not db_zone or db_zone.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    
    if zone_update.name:
        db_zone.name = zone_update.name
    if zone_update.description is not None:
        db_zone.description = zone_update.description
    
    db.commit()
    db.refresh(db_zone)
    return db_zone


@router.delete("/zones/{zone_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_zone(
    zone_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user_from_header)
):
    """Delete a zone."""
    db_zone = db.query(Zone).filter(Zone.id == zone_id).first()
    if not db_zone or db_zone.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    
    db.delete(db_zone)
    db.commit()


# ============= Coordinate Endpoints =============

@router.post("/zones/{zone_id}/coordinates", response_model=CoordinateResponse)
def add_coordinate(
    zone_id: int,
    coordinate: CoordinateCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user_from_header)
):
    """Add a coordinate to a zone."""
    zone = db.query(Zone).filter(Zone.id == zone_id).first()
    if not zone or zone.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    
    db_coordinate = Coordinate(
        longitude=coordinate.longitude,
        latitude=coordinate.latitude,
        zone_id=zone_id,
        order=coordinate.order
    )
    db.add(db_coordinate)
    db.commit()
    db.refresh(db_coordinate)
    
    # Recalculate zone area
    coords = db.query(Coordinate).filter(Coordinate.zone_id == zone_id).order_by(Coordinate.order).all()
    if len(coords) >= 3:
        coords_list = [(c.longitude, c.latitude) for c in coords]
        try:
            zone.area_m2 = calculate_polygon_area(coords_list)
            db.commit()
        except Exception:
            pass
    
    return db_coordinate


@router.get("/zones/{zone_id}/coordinates", response_model=List[CoordinateResponse])
def list_coordinates(
    zone_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user_from_header)
):
    """List all coordinates for a zone."""
    zone = db.query(Zone).filter(Zone.id == zone_id).first()
    if not zone or zone.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    
    coordinates = db.query(Coordinate).filter(Coordinate.zone_id == zone_id).order_by(Coordinate.order).all()
    return coordinates


@router.put("/coordinates/{coordinate_id}", response_model=CoordinateResponse)
def update_coordinate(
    coordinate_id: int,
    coordinate_update: CoordinateUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user_from_header)
):
    """Update a coordinate."""
    db_coordinate = db.query(Coordinate).filter(Coordinate.id == coordinate_id).first()
    if not db_coordinate or db_coordinate.zone.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    
    db_coordinate.longitude = coordinate_update.longitude
    db_coordinate.latitude = coordinate_update.latitude
    db_coordinate.order = coordinate_update.order
    
    db.commit()
    db.refresh(db_coordinate)
    
    # Recalculate zone area
    zone = db_coordinate.zone
    coords = db.query(Coordinate).filter(Coordinate.zone_id == zone.id).order_by(Coordinate.order).all()
    if len(coords) >= 3:
        coords_list = [(c.longitude, c.latitude) for c in coords]
        try:
            zone.area_m2 = calculate_polygon_area(coords_list)
            db.commit()
        except Exception:
            pass
    
    return db_coordinate


@router.delete("/coordinates/{coordinate_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_coordinate(
    coordinate_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user_from_header)
):
    """Delete a coordinate."""
    db_coordinate = db.query(Coordinate).filter(Coordinate.id == coordinate_id).first()
    if not db_coordinate or db_coordinate.zone.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    
    zone = db_coordinate.zone
    db.delete(db_coordinate)
    db.commit()
    
    # Recalculate zone area
    coords = db.query(Coordinate).filter(Coordinate.zone_id == zone.id).order_by(Coordinate.order).all()
    if len(coords) >= 3:
        coords_list = [(c.longitude, c.latitude) for c in coords]
        try:
            zone.area_m2 = calculate_polygon_area(coords_list)
            db.commit()
        except Exception:
            pass
