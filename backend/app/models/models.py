from datetime import datetime

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import relationship

from app.core.database import Base


class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    collections = relationship("Collection", back_populates="owner")
    zones = relationship("Zone", back_populates="creator")


class Collection(Base):
    __tablename__ = "collections"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    description = Column(String, nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    owner = relationship("User", back_populates="collections")
    zones = relationship("Zone", back_populates="collection", cascade="all, delete-orphan")
    __table_args__ = (UniqueConstraint('name', 'user_id', name='unique_collection_name_per_user'),)


class Zone(Base):
    __tablename__ = "zones"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    description = Column(String, nullable=True)
    collection_id = Column(Integer, ForeignKey("collections.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    area_m2 = Column(Float, nullable=True)  # Calculated server-side
    created_at = Column(DateTime, default=datetime.utcnow)

    collection = relationship("Collection", back_populates="zones")
    creator = relationship("User", back_populates="zones")
    coordinates = relationship("Coordinate", back_populates="zone", cascade="all, delete-orphan")
    __table_args__ = (UniqueConstraint('name', 'collection_id', name='unique_zone_name_per_collection'),)


class Coordinate(Base):
    __tablename__ = "coordinates"

    id = Column(Integer, primary_key=True, index=True)
    longitude = Column(Float, nullable=False)  # In decimal degrees
    latitude = Column(Float, nullable=False)   # In decimal degrees
    zone_id = Column(Integer, ForeignKey("zones.id"), nullable=False)
    order = Column(Integer, nullable=False)  # Order in polygon
    created_at = Column(DateTime, default=datetime.utcnow)

    zone = relationship("Zone", back_populates="coordinates")
