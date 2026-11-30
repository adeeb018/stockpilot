
from sqlalchemy import inspect

from app.models.base import Base

# Only expose business tables required for analytical questions.
ALLOWED_TABLES = {
    "products",
    "categories",
    "warehouses",
    "warehouse_locations",
    "inventory_balances",
    "inventory_movements",
    "stock_reservations",
    "orders",
    "order_items",
}

BUSINESS_DEFINITIONS = {
    "available_stock": (
        "Available stock = quantity_on_hand - quantity_reserved"
    ),
    "on_hand_stock": "quantity_on_hand",
    "reserved_stock": "quantity_reserved",
    "inventory_movement": (
        "A stock change recorded in inventory_movements"
    ),
    "movement_quantity": (
        "quantity_delta can be positive or negative"
    ),
    "order_value": (
        "Use order total_amount for the stored order total"
    ),
}

def get_schema_catalog() -> dict:
    catalog = {}

    for table_name in sorted(ALLOWED_TABLES):
        table = Base.metadata.tables.get(table_name)

        if table is None:
            raise RuntimeError(
                f"Allowed table '{table_name}' is missing from SQLAlchemy metadata"
            )

        columns = []

        for column in table.columns:
            columns.append({
                "name": column.name,
                "type": str(column.type),
                "nullable": column.nullable,
                "primary_key": column.primary_key,
            })

        foreign_keys = []

        for foreign_key in table.foreign_keys:
            foreign_keys.append({
                "column": foreign_key.parent.name,
                "references": (
                    f"{foreign_key.column.table.name}."
                    f"{foreign_key.column.name}"
                ),
            })

        catalog[table_name] = {
            "columns": columns,
            "foreign_keys": foreign_keys,
        }

    return {
        "tables": catalog,
        "business_definitions": BUSINESS_DEFINITIONS,
    }
