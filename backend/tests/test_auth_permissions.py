from app.services.auth_service import DEFAULT_ADMIN_PERMISSIONS


def test_default_owner_permissions_include_create_and_confirm_separately():
    assert "order.create" in DEFAULT_ADMIN_PERMISSIONS
    assert "order.confirm" in DEFAULT_ADMIN_PERMISSIONS
    assert "order.cancel" in DEFAULT_ADMIN_PERMISSIONS
    assert "order.fulfill" in DEFAULT_ADMIN_PERMISSIONS
