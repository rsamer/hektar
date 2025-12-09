CREDENTIALS = {"email": "surveyor@example.com", "password": "test-password-1"}

# A small square near Vienna, listed in polygon order.
SQUARE = [
    {"longitude": 16.30, "latitude": 48.20, "order": 0},
    {"longitude": 16.31, "latitude": 48.20, "order": 1},
    {"longitude": 16.31, "latitude": 48.21, "order": 2},
    {"longitude": 16.30, "latitude": 48.21, "order": 3},
]


class TestHealth:
    def test_reports_ok(self, client):
        response = client.get("/health")
        assert response.status_code == 200
        assert response.json()["status"] == "ok"


class TestRegistration:
    def test_creates_a_user(self, client):
        response = client.post("/api/auth/register", json=CREDENTIALS)
        assert response.status_code == 200
        assert response.json()["email"] == CREDENTIALS["email"]
        assert "password" not in response.json()
        assert "password_hash" not in response.json()

    def test_rejects_a_duplicate_email(self, client):
        client.post("/api/auth/register", json=CREDENTIALS)
        response = client.post("/api/auth/register", json=CREDENTIALS)
        assert response.status_code == 400

    def test_rejects_a_short_password(self, client):
        response = client.post(
            "/api/auth/register", json={"email": "a@example.com", "password": "short"}
        )
        assert response.status_code == 422

    def test_rejects_a_malformed_email(self, client):
        response = client.post(
            "/api/auth/register", json={"email": "not-an-email", "password": "long-enough"}
        )
        assert response.status_code == 422


class TestLogin:
    def test_returns_a_bearer_token(self, client):
        client.post("/api/auth/register", json=CREDENTIALS)
        response = client.post("/api/auth/login", json=CREDENTIALS)
        assert response.status_code == 200
        assert response.json()["token_type"] == "bearer"
        assert response.json()["access_token"]

    def test_rejects_a_wrong_password(self, client):
        client.post("/api/auth/register", json=CREDENTIALS)
        response = client.post(
            "/api/auth/login",
            json={"email": CREDENTIALS["email"], "password": "wrong-password"},
        )
        assert response.status_code == 401

    def test_rejects_an_unknown_user(self, client):
        response = client.post("/api/auth/login", json=CREDENTIALS)
        assert response.status_code == 401

    def test_refuses_credentials_in_the_query_string(self, client):
        """Credentials in a URL leak into access logs, so the body is the only way in."""
        client.post("/api/auth/register", json=CREDENTIALS)
        response = client.post("/api/auth/login", params=CREDENTIALS)
        assert response.status_code == 422
        assert "access_token" not in response.json()


class TestAuthorization:
    def test_collections_require_a_token(self, client):
        assert client.get("/api/collections").status_code == 401

    def test_a_garbage_token_is_rejected(self, client):
        response = client.get(
            "/api/collections", headers={"Authorization": "Bearer not-a-real-token"}
        )
        assert response.status_code == 401


class TestCollections:
    def test_create_then_list(self, client, auth_headers):
        created = client.post(
            "/api/collections", json={"name": "Forest A"}, headers=auth_headers
        )
        assert created.status_code == 200

        listed = client.get("/api/collections", headers=auth_headers)
        assert [c["name"] for c in listed.json()] == ["Forest A"]

    def test_rejects_a_duplicate_name_for_the_same_user(self, client, auth_headers):
        client.post("/api/collections", json={"name": "Forest A"}, headers=auth_headers)
        duplicate = client.post(
            "/api/collections", json={"name": "Forest A"}, headers=auth_headers
        )
        assert duplicate.status_code == 400

    def test_update_and_delete(self, client, auth_headers):
        collection_id = client.post(
            "/api/collections", json={"name": "Forest A"}, headers=auth_headers
        ).json()["id"]

        updated = client.put(
            f"/api/collections/{collection_id}",
            json={"name": "Forest B"},
            headers=auth_headers,
        )
        assert updated.json()["name"] == "Forest B"

        assert (
            client.delete(
                f"/api/collections/{collection_id}", headers=auth_headers
            ).status_code
            == 204
        )
        assert (
            client.get(
                f"/api/collections/{collection_id}", headers=auth_headers
            ).status_code
            == 404
        )


class TestZones:
    def _collection_id(self, client, auth_headers):
        return client.post(
            "/api/collections", json={"name": "Forest A"}, headers=auth_headers
        ).json()["id"]

    def test_creating_a_zone_calculates_its_area(self, client, auth_headers):
        collection_id = self._collection_id(client, auth_headers)
        response = client.post(
            "/api/zones",
            json={"name": "Plot 1", "collection_id": collection_id, "coordinates": SQUARE},
            headers=auth_headers,
        )
        assert response.status_code == 200
        body = response.json()
        assert len(body["coordinates"]) == 4
        assert body["area_m2"] > 0

    def test_zone_needs_an_existing_collection(self, client, auth_headers):
        response = client.post(
            "/api/zones",
            json={"name": "Plot 1", "collection_id": 9999, "coordinates": []},
            headers=auth_headers,
        )
        assert response.status_code == 404

    def test_deleting_a_collection_removes_its_zones(self, client, auth_headers):
        collection_id = self._collection_id(client, auth_headers)
        zone_id = client.post(
            "/api/zones",
            json={"name": "Plot 1", "collection_id": collection_id, "coordinates": SQUARE},
            headers=auth_headers,
        ).json()["id"]

        client.delete(f"/api/collections/{collection_id}", headers=auth_headers)
        assert client.get(f"/api/zones/{zone_id}", headers=auth_headers).status_code == 404


class TestCoordinateValidation:
    def test_rejects_an_out_of_range_latitude(self, client, auth_headers):
        collection_id = client.post(
            "/api/collections", json={"name": "Forest A"}, headers=auth_headers
        ).json()["id"]
        response = client.post(
            "/api/zones",
            json={
                "name": "Plot 1",
                "collection_id": collection_id,
                "coordinates": [{"longitude": 16.3, "latitude": 91.0, "order": 0}],
            },
            headers=auth_headers,
        )
        assert response.status_code == 422


class TestUserIsolation:
    def test_a_user_cannot_read_another_users_collection(self, client, auth_headers):
        collection_id = client.post(
            "/api/collections", json={"name": "Forest A"}, headers=auth_headers
        ).json()["id"]

        other = {"email": "intruder@example.com", "password": "test-password-2"}
        client.post("/api/auth/register", json=other)
        other_token = client.post("/api/auth/login", json=other).json()["access_token"]
        other_headers = {"Authorization": f"Bearer {other_token}"}

        assert (
            client.get(
                f"/api/collections/{collection_id}", headers=other_headers
            ).status_code
            == 404
        )
        assert client.get("/api/collections", headers=other_headers).json() == []
