import pytest
from httpx import AsyncClient
from app.main import app
from app.auth import verify_token
from app.database import get_supabase
from unittest.mock import MagicMock, patch

# Mock user for testing
class MockUser:
    def __init__(self, id, email):
        self.id = id
        self.email = email

@pytest.fixture
def mock_user():
    return MockUser(id="test-user-id", email="test@example.com")

@pytest.fixture
async def client():
    async with AsyncClient(app=app, base_url="http://test") as ac:
        yield ac

@pytest.mark.asyncio
async def test_read_root(client):
    response = await client.get("/")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}

@pytest.mark.asyncio
async def test_list_campaigns_unauthorized(client):
    # Without Auth header, it should fail
    response = await client.get("/v2/campaigns")
    assert response.status_code == 403 # HTTPBearer default if no token

@pytest.mark.asyncio
async def test_v2_campaigns_logic_independence():
    """
    Verify that the v2_campaigns router can be imported and initialized
    independently of the legacy logic.
    """
    from app.routers.v2_campaigns import router as v2_router
    assert v2_router.prefix == "/v2/campaigns"
    assert len(v2_router.routes) >= 5 # generate, list, get, patch, delete, regenerate

@patch("app.routers.v2_campaigns.verify_token")
@patch("app.routers.v2_campaigns.get_supabase")
@pytest.mark.asyncio
async def test_list_campaigns_authorized(mock_get_supabase, mock_verify, client, mock_user):
    # Override the dependency for this test
    app.dependency_overrides[verify_token] = lambda: mock_user
    
    # Mock Supabase response
    mock_supabase = MagicMock()
    mock_get_supabase.return_value = mock_supabase
    
    mock_query = MagicMock()
    mock_supabase.table.return_value = mock_query
    mock_query.select.return_value = mock_query
    mock_query.eq.return_value = mock_query
    mock_query.order.return_value = mock_query
    mock_query.limit.return_value = mock_query
    
    # Return empty list
    mock_query.execute.return_value = MagicMock(data=[])
    
    response = await client.get("/v2/campaigns", headers={"Authorization": "Bearer test-token"})
    
    assert response.status_code == 200
    assert isinstance(response.json(), list)
    
    # Clean up
    app.dependency_overrides.clear()
