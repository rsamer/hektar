# Development guide

Setup and day-to-day tasks. For what the project is, see [README.md](README.md);
for conventions and the pull request checklist, see
[CONTRIBUTING.md](CONTRIBUTING.md).

## Requirements

- Python 3.11 or newer (3.9 works; CI covers 3.11 and 3.12)
- Node 20 or newer
- Docker with the Compose plugin, if you want the containerised setup

## Setup

### Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements-dev.txt
cp ../.env.example .env
uvicorn app.main:app --reload
```

The API is then on http://localhost:8000, with documentation at `/docs`.

`requirements.txt` holds runtime dependencies; `requirements-dev.txt` includes it
and adds `pytest`, `httpx` and `ruff`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

The dev server runs on http://localhost:5173 and proxies `/api` to port 8000, so
the backend needs to be running too.

### Both, in containers

```bash
docker compose up --build
```

Compose mounts `backend/app` and `frontend/src` into the containers, so edits
reload without a rebuild. The SQLite file lives in the `hektar-data` volume,
not in your working tree. Rebuild when dependencies change.

## Tests and linting

```bash
cd backend
pytest -q                 # full suite
pytest tests/test_geodesy.py -q
ruff check .              # lint
ruff check --fix .        # autofix what it can
```

```bash
cd frontend
npm run typecheck         # tsc --noEmit
npm run build             # tsc --noEmit && vite build
```

The frontend builds with `strict`, `noUnusedLocals` and `noUnusedParameters`, so
an unused variable fails the build rather than producing a warning.

### How the backend tests are wired

`tests/conftest.py` sets `SECRET_KEY` and `DATABASE_URL` before importing the
application, because settings are read at import time. It provides three
fixtures:

- `db_session` — a fresh in-memory SQLite database per test, using `StaticPool`
  so every connection sees the same database
- `client` — a `TestClient` with `get_db` overridden to use that session
- `auth_headers` — registers a user, logs in, and returns the bearer header

Pure calculations are tested in `test_geodesy.py`, which imports no HTTP stack;
endpoint behaviour is tested in `test_api.py`.

## Common tasks

### Adding an endpoint

1. Add request and response models to `app/schemas/schemas.py`.
2. Add the route to `app/api/routes.py`, taking
   `user: User = Depends(get_current_user_from_header)` for anything that
   touches user data, and filtering queries by `user.id`.
3. Add a client method to `frontend/src/utils/api.ts`.
4. Add a test to `backend/tests/test_api.py`.

### Adding a database model

1. Add the class to `app/models/models.py`.
2. Import it in `app/main.py` so `Base.metadata.create_all` sees it.
3. Delete the existing database file, or the new table will not appear —
   there is no migration tool yet.

### Adding a user-facing string

Add the key to **both** `frontend/src/locales/en.json` and `de.json`, then use it
through `const { t } = useTranslation()`. German is the default language.

### Changing the area calculation

`calculate_polygon_area` lives in `app/core/geodesy.py`. The tests in
`TestPolygonArea` assert properties rather than fixed values — positivity,
independence from winding direction and from whether the ring is explicitly
closed, and monotonicity with size — so a more accurate implementation should
keep passing without changes.

## Security model

What the authentication actually guarantees, and what it does not. Worth reading
before you touch `app/api/auth.py`, `app/core/security.py`, or add an endpoint.

- Passwords are hashed with bcrypt. The plain password is never stored and never
  appears in a response.
- Login credentials go in the **request body**, not the query string, so they do
  not end up in access logs, proxy logs or browser history. Keep it that way.
- A token is a signed JWT carrying only the user's email and an expiry. It is
  checked by `get_current_user_from_header` in `app/api/routes.py`. **Every route
  that touches user data must depend on it and filter by `user.id`** — that
  dependency and that filter are the only things separating one account's records
  from another's. There is no row-level security underneath.

Known properties of the current design. These are deliberate trade-offs for a
small self-hosted app, not bugs to report:

- **Tokens are stored in `localStorage`**, so any script running on the page can
  read them. There is no HttpOnly-cookie path.
- **Tokens cannot be revoked** before they expire (24 hours by default). There is
  no refresh token and no log-out-everywhere.
- **There is no rate limiting** on registration or login. Add it at the proxy if
  the instance is reachable from a network.
- **SQLite is the default.** It suits a single backend process, not several
  writing at once.

The steps for exposing an instance to a network are the
[Deploying](README.md#deploying) checklist in the README.

## Troubleshooting

**Port already in use**

```bash
lsof -ti:8000 | xargs kill -9
lsof -ti:5173 | xargs kill -9
```

**Everyone is logged out after a backend restart** — expected when `SECRET_KEY`
is unset: a random key is generated at each startup. Set it in `backend/.env`.

**CORS errors in the browser console** — `CORS_ORIGINS` must list the exact
origin you are loading the frontend from. A wildcard does not work alongside
credentialed requests.

**Backend refuses to start** — with `ENVIRONMENT=production`, a missing
`SECRET_KEY` is a hard failure by design. Set one, or switch back to
`development`.

**Schema changes are not showing up** — tables are only created if they do not
exist. Remove the database file (or `docker compose down -v`) and restart.

**Live GPS mode does nothing on a phone yet** — the page is being served over plain
HTTP. `navigator.geolocation` is only available in a secure context, so it works
on `localhost` during development but not on `http://<ip>:5173`. Put the
instance behind HTTPS, or use a tunnel that terminates TLS, and add the resulting
origin to `CORS_ORIGINS`.

**Stale frontend types** — remove `node_modules/.vite` and `*.tsbuildinfo`, then
rebuild.

## Building images

```bash
docker build -t hektar-backend ./backend
docker build --target production -t hektar-frontend ./frontend
```

The frontend Dockerfile has three targets: `development` (Vite with HMR, used by
Compose), `build`, and `production` (the static bundle served by nginx). The
backend image runs as a non-root user and writes its database to `/app/data`.

## Resources

- [FastAPI](https://fastapi.tiangolo.com/)
- [SQLAlchemy](https://docs.sqlalchemy.org/)
- [Pydantic](https://docs.pydantic.dev/)
- [React](https://react.dev/)
- [react-leaflet](https://react-leaflet.js.org/)
- [Shapely](https://shapely.readthedocs.io/)
