
from app.ai.sql.schema_catalog import (
    ALLOWED_TABLES,
    get_schema_catalog,
)


def test_schema_catalog_contains_allowed_tables():
    catalog = get_schema_catalog()

    assert set(catalog["tables"].keys()) == ALLOWED_TABLES


def test_schema_catalog_contains_inventory_columns():
    catalog = get_schema_catalog()

    columns = {
        column["name"]
        for column in catalog["tables"]["inventory_balances"]["columns"]
    }

    assert "quantity_on_hand" in columns
    assert "quantity_reserved" in columns


def test_schema_catalog_excludes_sensitive_tables():
    catalog = get_schema_catalog()

    assert "users" not in catalog["tables"]
    assert "auth_sessions" not in catalog["tables"]
    assert "conversations" not in catalog["tables"]


def test_schema_catalog_contains_business_definitions():
    catalog = get_schema_catalog()

    assert "available_stock" in catalog["business_definitions"]
