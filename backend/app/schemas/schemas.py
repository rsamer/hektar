from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, field_validator

# ============= User Schemas =============

class UserCreate(BaseModel):
    email: EmailStr
    password: str

    @field_validator('password')
    @classmethod
    def password_min_length(cls, v):
        if len(v) < 8:
            raise ValueError('Password must be at least 8 characters')
        return v


class UserResponse(BaseModel):
    id: int
    email: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LoginRequest(BaseModel):
    # Deliberately a plain str, not EmailStr: a malformed address should fail
    # authentication like any other bad credential, not with a 422 that tells
    # an attacker the address was never the reason.
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str


# ============= Coordinate Schemas =============

class CoordinateCreate(BaseModel):
    longitude: float
    latitude: float
    order: int

    @field_validator('longitude')
    @classmethod
    def validate_longitude(cls, v):
        if not -180 <= v <= 180:
            raise ValueError('Longitude must be between -180 and 180')
        return v

    @field_validator('latitude')
    @classmethod
    def validate_latitude(cls, v):
        if not -90 <= v <= 90:
            raise ValueError('Latitude must be between -90 and 90')
        return v


class CoordinateUpdate(BaseModel):
    longitude: float
    latitude: float
    order: int


class CoordinateResponse(BaseModel):
    id: int
    longitude: float
    latitude: float
    zone_id: int
    order: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ============= Zone Schemas =============

class ZoneCreate(BaseModel):
    name: str
    description: Optional[str] = None
    collection_id: int
    coordinates: List[CoordinateCreate] = []


class ZoneUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


class ZoneResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    collection_id: int
    user_id: int
    area_m2: Optional[float]
    created_at: datetime
    coordinates: List[CoordinateResponse]

    model_config = ConfigDict(from_attributes=True)


# ============= Collection Schemas =============

class CollectionCreate(BaseModel):
    name: str
    description: Optional[str] = None


class CollectionUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


class CollectionResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    user_id: int
    created_at: datetime
    zones: List[ZoneResponse]

    model_config = ConfigDict(from_attributes=True)


class CollectionDetailResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    user_id: int
    created_at: datetime
    zones: List[ZoneResponse]

    model_config = ConfigDict(from_attributes=True)
