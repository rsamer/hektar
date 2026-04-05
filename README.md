# Hektar

[![CI](https://github.com/USERNAME/REPOSITORY/actions/workflows/ci.yml/badge.svg)](https://github.com/USERNAME/REPOSITORY/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A self-hosted web application for mapping areas of land and measuring how big
they are.

---

## What it is

Hektar is for anyone who needs to draw the outline of a piece of land and know
how big it is.

You walk or trace the edge of the land, save the corner points, and Hektar joins
them into a shape, draws it on a map, and works out the area inside — in square
metres, shown as hectares and acres. There are three ways to add a point: tap it
on a satellite map, type the coordinates in decimal degrees or in
degrees/minutes/seconds, or paste a whole list at once from a handheld GPS or a
spreadsheet. On a phone outdoors, live mode reads the device's GPS so you can add
your current position while standing on each corner.

Records are kept in two levels. A **zone** is one connected piece of land: a
single shape with a name, an optional description, its corner points and its
area. A **collection** is a group of related zones, and shows their combined
area. Every account sees only its own data.

The whole thing runs from a single `docker compose up`, stores data in a local
SQLite file, and depends on no third-party service beyond map tiles. The
interface ships in German (the default) and English.

### What it is not

Hektar is for keeping your own records. It is not an official or legal tool.
The area is worked out by flattening the coordinates onto a plane (see
[Measurement accuracy](#measurement-accuracy)), which is good enough for everyday
use but is not survey-grade, and the numbers carry no legal weight. Hektar does
not replace a licensed surveyor or professional measuring equipment.

---

## Features

**Capturing boundaries**

- Tap or click on the map to drop boundary points; tap an existing point to
  remove it, or drag it to adjust
- Live GPS mode adds your current device position as a boundary point, with an
  accuracy readout
- Type coordinates in decimal degrees (`47.5162 14.5501`) or DMS
  (`47°30'58.3"N 14°33'0.4"E`)
- Bulk import: paste a whole list of coordinate pairs, one per line

**Viewing and measuring**

- Satellite and street map layers, backed by OpenStreetMap tiles
- Polygon overlay with numbered boundary markers
- Live area preview that updates as points are added or moved, before saving
- Area shown in hectares and acres; collections show a combined total
- Map thumbnail for each collection

**Organising**

- Collections group related zones; zones hold the coordinates
- Full create / edit / delete for collections, zones and individual coordinates
- Per-user data isolation — accounts cannot see each other's records
- Duplicate names are rejected within a collection, and across a user's
  collections

**Platform**

- Multi-user registration and JWT login, with bcrypt password hashing
- German and English interface, switchable at runtime
- Mobile-friendly layout for use outdoors
- Interactive API documentation generated at `/docs`
- Runs as two containers via Docker Compose

---

## Screenshots

<!-- Add screenshots here: a collection list, the map view with a polygon, and
     the mobile capture screen are the three that show the most. -->

---

## Quick start

### With Docker Compose

```bash
git clone https://github.com/USERNAME/hektar.git
cd hektar
cp .env.example backend/.env      # then set SECRET_KEY
docker compose up --build
```

| Service | URL |
| --- | --- |
| Frontend | http://localhost:5173 |
| API | http://localhost:8000 |
| API documentation | http://localhost:8000/docs |

Or run `./start.sh`, which performs the same steps and creates `backend/.env`
for you if it is missing.

### Without Docker

**Backend** (Python 3.11 or newer recommended):

```bash
cd backend
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp ../.env.example .env
uvicorn app.main:app --reload
```

**Frontend** (Node 20 or newer):

```bash
cd frontend
npm install
npm run dev
```

Vite proxies `/api` to `http://localhost:8000`, so both servers need to be
running.

---

## Configuration

The backend reads its configuration from the environment, or from `backend/.env`.
Copy [`.env.example`](.env.example) to get started.

| Variable | Default | Purpose |
| --- | --- | --- |
| `ENVIRONMENT` | `development` | Set to `production` to enforce the `SECRET_KEY` check |
| `SECRET_KEY` | *(generated per start)* | Signing key for JWTs. Generate with `openssl rand -hex 32` |
| `DATABASE_URL` | `sqlite:///./hektar.db` | Any SQLAlchemy connection URL |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `1440` | Token lifetime in minutes |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed frontend origins, comma-separated or JSON |

Two behaviours are worth knowing:

- When `SECRET_KEY` is unset in development, a random key is generated at
  startup. This keeps first-run setup frictionless, but every restart
  invalidates existing tokens and forces users to log in again.
- When `ENVIRONMENT=production` and `SECRET_KEY` is unset, the application
  refuses to start rather than signing tokens with a throwaway key.

`CORS_ORIGINS` must list exact origins. A wildcard cannot be combined with
credentialed requests — browsers reject the response.

---

## How it works

### Concepts

```
User
 └── Collection            "Home property"          total area across zones
      └── Zone             "North field"            shape + calculated area
           └── Coordinate  ordered lat/lon points   defines the boundary
```

A zone needs at least three coordinates before it encloses an area. Coordinates
carry an explicit `order` field, which fixes the sequence the edges are drawn in
— reordering points changes the shape, not just the list.

### Area calculation

Area is calculated server-side, not in the browser, so every client gets the same
number and stored areas stay consistent. It is recalculated automatically
whenever a zone's coordinates are created, updated or deleted, and cached on the
zone as `area_m2`.

The calculation projects the WGS84 longitude/latitude pairs onto a plane using an
equirectangular projection centred on each vertex's latitude, then applies the
shoelace formula.

### Measurement accuracy

The projection above distorts the shape, and the distortion grows with the size
of the area and its distance from the equator. For an area of a few hectares at
middle latitudes the error is small enough for everyday use; it gets worse for
large areas, areas spanning a wide range of latitude, and anything near the
poles.

If you need survey-grade numbers, replace `calculate_polygon_area` in
[`backend/app/core/geodesy.py`](backend/app/core/geodesy.py) with a geodesic
computation on the WGS84 ellipsoid — `pyproj.Geod.geometry_area_perimeter` is a
drop-in path. This is on the [roadmap](#roadmap).

### Coordinate formats

Both input fields and bulk import accept:

| Format | Example |
| --- | --- |
| Decimal degrees | `47.5162 14.5501` |
| Decimal degrees, comma-separated | `47.5162, 14.5501` |
| DMS with symbols | `47°30'58.3"N 14°33'0.4"E` |
| DMS, space-separated | `47 30 58.3 N, 14 33 0.4 E` |
| Colon-separated | `47:30:58.3` |

Southern and western coordinates are written with an `S`/`W` suffix or a leading
minus sign. Bulk import takes one pair per line, latitude first:

```
47.5162 14.5501
47.5168 14.5510
47.5171 14.5495
```

---

## Architecture

```
Browser
  │  React 18 + TypeScript, Leaflet map, react-i18next
  │  Vite dev server on :5173  (nginx in production)
  ▼
FastAPI on :8000
  │  JWT auth · Pydantic validation · SQLAlchemy ORM · Shapely geometry
  ▼
SQLite  (or any SQLAlchemy-supported database via DATABASE_URL)
```

### Stack

| Layer | Technology |
| --- | --- |
| Backend | FastAPI, SQLAlchemy 2, Pydantic 2, Shapely, python-jose, passlib/bcrypt |
| Frontend | React 18, TypeScript, Vite, Leaflet + react-leaflet, Axios, react-i18next |
| Database | SQLite by default; any SQLAlchemy URL |
| Packaging | Docker, Docker Compose, nginx for the production frontend image |

### Repository layout

```
hektar/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── auth.py          registration, login, token issuing
│   │   │   └── routes.py        collections, zones, coordinates
│   │   ├── core/
│   │   │   ├── config.py        environment-driven settings
│   │   │   ├── database.py      engine and session factory
│   │   │   ├── geodesy.py       coordinate parsing and area calculation
│   │   │   └── security.py      hashing and JWT encode/decode
│   │   ├── models/models.py     SQLAlchemy tables
│   │   ├── schemas/schemas.py   request and response models
│   │   └── main.py              application setup, CORS, health check
│   ├── tests/                   pytest suite
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/          Header, MapView, CollectionMapPreview, LanguageSwitcher
│   │   ├── pages/               login, collections, zones, create/edit screens
│   │   ├── contexts/            authentication state
│   │   ├── locales/             de.json, en.json
│   │   ├── utils/               API client, coordinate helpers
│   │   └── styles/
│   ├── nginx.conf               production static serving
│   └── Dockerfile               multi-stage: development, build, production
├── .github/workflows/ci.yml     backend, frontend, docker and secret-scan jobs
├── .githooks/pre-commit        blocks committed secrets and .env files
├── .gitleaks.toml              secret-scanner rules
├── docker-compose.yml
├── CONTRIBUTING.md
└── DEVELOPMENT.md
```

### Data model

| Table | Columns |
| --- | --- |
| `users` | `id`, `email` (unique), `password_hash`, `created_at` |
| `collections` | `id`, `name`, `description`, `user_id`, `created_at` — unique on (`name`, `user_id`) |
| `zones` | `id`, `name`, `description`, `collection_id`, `user_id`, `area_m2`, `created_at` — unique on (`name`, `collection_id`) |
| `coordinates` | `id`, `longitude`, `latitude`, `zone_id`, `order`, `created_at` |

Deleting a collection cascades to its zones; deleting a zone cascades to its
coordinates. Tables are created automatically at startup — there is no migration
tool yet, so changing a model means recreating the database.

---

## API

Interactive documentation is served at `/docs` while the backend is running.
All endpoints except registration, login and `/health` require an
`Authorization: Bearer <token>` header.

### Authentication

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create an account. Body: `{"email": ..., "password": ...}`. Minimum password length is 8 |
| `POST` | `/api/auth/login` | Exchange credentials for a token. Body: `{"email": ..., "password": ...}` |

### Collections

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/collections` | List the current user's collections |
| `POST` | `/api/collections` | Create a collection |
| `GET` | `/api/collections/{id}` | Fetch one collection with its zones |
| `PUT` | `/api/collections/{id}` | Rename or re-describe |
| `DELETE` | `/api/collections/{id}` | Delete, cascading to zones |

### Zones

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/zones` | Create a zone, optionally with its full coordinate list |
| `GET` | `/api/zones/{id}` | Fetch a zone with coordinates and area |
| `PUT` | `/api/zones/{id}` | Update name or description |
| `DELETE` | `/api/zones/{id}` | Delete, cascading to coordinates |

### Coordinates

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/zones/{zone_id}/coordinates` | List a zone's coordinates in order |
| `POST` | `/api/zones/{zone_id}/coordinates` | Append a coordinate and recalculate area |
| `PUT` | `/api/coordinates/{id}` | Move a point and recalculate area |
| `DELETE` | `/api/coordinates/{id}` | Remove a point and recalculate area |

### Example

```bash
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"surveyor@example.com","password":"a-good-password"}'

TOKEN=$(curl -s -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"surveyor@example.com","password":"a-good-password"}' \
  | python3 -c "import json,sys; print(json.load(sys.stdin)['access_token'])")

curl -X POST http://localhost:8000/api/collections \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"Home property"}'
```

---

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) for detailed setup, and
[CONTRIBUTING.md](CONTRIBUTING.md) for conventions.

```bash
# Backend: lint and test
cd backend
pip install -r requirements-dev.txt
ruff check .
pytest -q

# Frontend: type-check and build
cd frontend
npm run typecheck
npm run build
```

CI runs the same commands on every push and pull request, across Python 3.11 and
3.12, and also builds both Docker images.

---

## Deploying

Before exposing Hektar to a network:

- [ ] Set `SECRET_KEY` from `openssl rand -hex 32`
- [ ] Set `ENVIRONMENT=production` so a missing key fails loudly
- [ ] Set `CORS_ORIGINS` to your real frontend origin
- [ ] Terminate TLS in front of the API — credentials and tokens travel in the clear otherwise
- [ ] Build the frontend production image (`docker build --target production ./frontend`), which serves the static bundle through nginx instead of the Vite dev server
- [ ] Move off SQLite if more than one backend process will run
- [ ] Back up the database volume (`hektar-data`)
- [ ] Put rate limiting in front of `/api/auth/*`

---

## Roadmap

- Geodesic area calculation on the WGS84 ellipsoid
- GeoJSON and KML export, and import from file
- Database migrations (Alembic)
- Distance and bearing between points
- Sharing collections between accounts
- Offline capture for field use without connectivity

---

## License

[MIT](LICENSE)
