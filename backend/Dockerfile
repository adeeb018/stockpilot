
FROM python:3.12-slim

# Python runtime settings
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Copy project metadata and application source
COPY pyproject.toml .
COPY app ./app
COPY migrations ./migrations
COPY alembic.ini .

# Install application and dependencies
RUN pip install --no-cache-dir .

# Create a non-root application user
RUN groupadd --system app && \
    useradd --system --gid app --create-home app && \
    chown -R app:app /app

USER app

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
