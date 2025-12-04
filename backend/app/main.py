from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth, routes
from app.core.config import get_settings
from app.core.database import Base, engine
from app.models.models import Collection, Coordinate, User, Zone  # noqa: F401

settings = get_settings()

# Tables are created on startup; there is no migration tool in the project yet.
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Hektar",
    description="Manage geographic zones, GPS coordinates and polygon areas.",
    version="1.0.0",
)

# Credentialed requests require an explicit origin list; "*" is rejected by browsers.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router)
app.include_router(routes.router)


@app.get("/health", tags=["health"])
def health_check():
    """Liveness probe."""
    return {"status": "ok", "environment": settings.environment}
