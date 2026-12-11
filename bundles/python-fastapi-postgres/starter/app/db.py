"""Accès base : moteur SQLModel et exécuteur minimal de migrations SQL."""

import os
from collections.abc import Iterator
from pathlib import Path

import psycopg
from sqlmodel import Session, create_engine

DATABASE_URL = os.environ.get("DATABASE_URL", "postgres://app:app@db:5432/app")
SQLALCHEMY_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
MIGRATIONS_DIR = Path(__file__).parent / "migrations"

engine = create_engine(SQLALCHEMY_URL, pool_size=10, max_overflow=10, pool_pre_ping=True)


def get_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session


def run_migrations() -> None:
    """Applique app/migrations/NNNN_nom.sql dans l'ordre, une fois chacun."""
    with psycopg.connect(DATABASE_URL) as conn:
        conn.execute("SELECT pg_advisory_xact_lock(7001)")
        conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)")
        done = {row[0] for row in conn.execute("SELECT name FROM schema_migrations")}
        for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
            if path.name in done:
                continue
            conn.execute(path.read_text())
            conn.execute("INSERT INTO schema_migrations (name) VALUES (%s)", (path.name,))
