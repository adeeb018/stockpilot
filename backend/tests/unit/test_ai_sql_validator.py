
import pytest

from app.ai.sql.sql_validator import (
    SQLValidationError,
    SQLValidator,
)


@pytest.fixture
def validator():
    return SQLValidator()


def test_valid_select_query(validator):
    sql = """
        SELECT name, sku
        FROM products
        LIMIT 10
    """

    result = validator.validate(sql)

    assert "SELECT" in result
    assert "products" in result


def test_select_without_limit_gets_default_limit(validator):
    sql = "SELECT name FROM products"

    result = validator.validate(sql)

    assert "LIMIT 100" in result


def test_reject_insert(validator):
    sql = """
        INSERT INTO products (name)
        VALUES ('Test')
    """

    with pytest.raises(SQLValidationError):
        validator.validate(sql)


def test_reject_multiple_statements(validator):
    sql = """
        SELECT name FROM products;
        DELETE FROM products;
    """

    with pytest.raises(SQLValidationError):
        validator.validate(sql)


def test_reject_unauthorized_table(validator):
    sql = "SELECT email FROM users"

    with pytest.raises(SQLValidationError):
        validator.validate(sql)


def test_reject_set_config(validator):
    sql = """
        SELECT set_config(
            'app.current_organization_id',
            'some-id',
            true
        )
    """

    with pytest.raises(SQLValidationError):
        validator.validate(sql)


def test_reject_select_into(validator):
    sql = """
        SELECT name
        INTO copied_products
        FROM products
    """

    with pytest.raises(SQLValidationError):
        validator.validate(sql)


def test_reject_empty_query(validator):
    with pytest.raises(SQLValidationError):
        validator.validate("")


def test_reject_pg_sleep(validator):
    sql = "SELECT pg_sleep(10) FROM products"

    with pytest.raises(SQLValidationError):
        validator.validate(sql)


def test_reject_current_setting(validator):
    sql = """
        SELECT current_setting(
            'app.current_organization_id'
        )
        FROM products
    """

    with pytest.raises(SQLValidationError):
        validator.validate(sql)


def test_reject_unauthorized_schema(validator):
    sql = "SELECT * FROM pg_catalog.pg_tables"

    with pytest.raises(SQLValidationError):
        validator.validate(sql)


def test_reject_information_schema(validator):
    sql = "SELECT * FROM information_schema.tables"

    with pytest.raises(SQLValidationError):
        validator.validate(sql)


def test_reject_table_valued_function(validator):
    sql = "SELECT * FROM generate_series(1, 10)"

    with pytest.raises(SQLValidationError):
        validator.validate(sql)


def test_reject_unapproved_function(validator):
    sql = "SELECT version() FROM products"

    with pytest.raises(SQLValidationError):
        validator.validate(sql)


def test_reject_common_table_expression(validator):
    sql = """
        WITH product_data AS (
            SELECT name FROM products
        )
        SELECT name FROM product_data
    """

    with pytest.raises(SQLValidationError):
        validator.validate(sql)


def test_reject_row_locking(validator):
    sql = "SELECT id FROM products FOR UPDATE"

    with pytest.raises(SQLValidationError):
        validator.validate(sql)


def test_limit_is_capped_at_100(validator):
    sql = "SELECT name FROM products LIMIT 10000"

    result = validator.validate(sql)

    assert "LIMIT 100" in result


def test_allow_aggregate_functions(validator):
    sql = """
        SELECT warehouse_id, SUM(quantity_on_hand)
        FROM inventory_balances
        GROUP BY warehouse_id
    """

    result = validator.validate(sql)

    assert "SUM" in result
    assert "LIMIT 100" in result


def test_allows_logical_operators():
    validator = SQLValidator()

    sql = """
        SELECT p.id
        FROM products p
        JOIN inventory_balances ib
            ON p.id = ib.product_id
            AND p.organization_id = ib.organization_id
        WHERE p.is_active = true
          AND ib.quantity_on_hand > 0
    """

    validated = validator.validate(sql)

    assert "AND" in validated.upper()