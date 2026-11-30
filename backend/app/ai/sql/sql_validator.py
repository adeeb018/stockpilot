
import sqlglot
from sqlglot import exp

from app.ai.sql.schema_catalog import ALLOWED_TABLES


class SQLValidationError(Exception):
    """Raised when generated SQL violates security rules."""


class SQLValidator:

    # Only explicitly approved SQL functions are allowed.
    ALLOWED_FUNCTIONS = {
        "COUNT",
        "SUM",
        "AVG",
        "MIN",
        "MAX",
        "COALESCE",
        "NULLIF",
        "ROUND",
        "ABS",
        "GREATEST",
        "LEAST",
        "LOWER",
        "UPPER",
        "TRIM",
        "BTRIM",
        "LENGTH",
        "CONCAT",
        "DATE_TRUNC",
        "DATE_PART",
        "TO_CHAR",
        "STRING_AGG",
        "ARRAY_AGG",
        "BOOL_AND",
        "BOOL_OR",
    }

    MAX_ROWS = 100

    FORBIDDEN_EXPRESSIONS = (
        exp.Insert,
        exp.Update,
        exp.Delete,
        exp.Create,
        exp.Drop,
        exp.Alter,
        exp.Command,
    )

    def validate(self, sql: str) -> str:

        if not sql or not sql.strip():
            raise SQLValidationError("SQL query is empty")

        try:
            statements = sqlglot.parse(sql, read="postgres")
        except sqlglot.errors.ParseError as exc:
            raise SQLValidationError(
                "Invalid SQL syntax"
            ) from exc

        # Exactly one statement.
        if len(statements) != 1 or statements[0] is None:
            raise SQLValidationError(
                "Only one SQL statement is allowed"
            )

        query = statements[0]

        # Only a SELECT statement is accepted.
        if not isinstance(query, exp.Select):
            raise SQLValidationError(
                "Only SELECT queries are allowed"
            )

        # Reject SELECT INTO.
        if query.args.get("into") is not None:
            raise SQLValidationError(
                "SELECT INTO is not allowed"
            )

        # CTEs are disabled initially to keep validation simple.
        if query.find(exp.With):
            raise SQLValidationError(
                "Common table expressions are not allowed yet"
            )

        # Reject SELECT FOR UPDATE / FOR SHARE.
        if query.args.get("locks"):
            raise SQLValidationError(
                "Row locking is not allowed"
            )

        # Reject OFFSET for now to limit expensive scans.
        if query.args.get("offset") is not None:
            raise SQLValidationError(
                "OFFSET is not allowed"
            )

        # Reject modification and command expressions anywhere
        # inside the query.
        for node in query.walk():
            if isinstance(node, self.FORBIDDEN_EXPRESSIONS):
                raise SQLValidationError(
                    "Data modification is not allowed"
                )

        # Validate referenced tables.
        table_nodes = list(query.find_all(exp.Table))

        if not table_nodes:
            raise SQLValidationError(
                "Query must reference an approved table"
            )

        for table in table_nodes:

            # Reject table-valued functions and other non-identifiers.
            if not isinstance(table.this, exp.Identifier):
                raise SQLValidationError(
                    "Table-valued expressions are not allowed"
                )

            # Only public schema or unqualified table names.
            if table.catalog:
                raise SQLValidationError(
                    "Catalog-qualified tables are not allowed"
                )

            if table.db and table.db.lower() != "public":
                raise SQLValidationError(
                    "Only the public schema is allowed"
                )

            table_name = table.name.lower()

            if table_name not in ALLOWED_TABLES:
                raise SQLValidationError(
                    f"Unauthorized table: {table_name}"
                )

        # Validate actual SQL function calls.

        # SQLGlot operators such as AND, OR, NOT are not database functions.
        for function in query.find_all(exp.Func):

            if isinstance(
                function,
                (
                    exp.And,
                    exp.Or,
                    exp.Not,
                ),
            ):
                continue

            if isinstance(function, exp.Anonymous):
                function_name = function.name.upper()
            else:
                function_name = function.sql_name().upper()

            if function_name not in self.ALLOWED_FUNCTIONS:
                raise SQLValidationError(
                    f"SQL function is not allowed: {function_name}"
                )

        # Enforce a maximum result size.
        limit = query.args.get("limit")

        if limit is None:
            query = query.limit(self.MAX_ROWS)

        else:
            limit_expression = limit.expression

            if (
                isinstance(limit_expression, exp.Literal)
                and limit_expression.is_number
            ):
                requested_limit = int(limit_expression.this)

                if requested_limit > self.MAX_ROWS:
                    query.set(
                        "limit",
                        exp.Limit(
                            expression=exp.Literal.number(
                                self.MAX_ROWS
                            )
                        ),
                    )
            else:
                # Dynamic limits are not accepted.
                query.set(
                    "limit",
                    exp.Limit(
                        expression=exp.Literal.number(
                            self.MAX_ROWS
                        )
                    ),
                )

        return query.sql(dialect="postgres")
