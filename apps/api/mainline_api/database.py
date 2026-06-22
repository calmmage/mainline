from __future__ import annotations

import os
from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from mainline_api.models import Base
from mainline_api.settings import get_settings


def database_url() -> str:
    return os.getenv("MAINLINE_TEST_DATABASE_URL") or get_settings().database_url


engine = create_engine(database_url(), pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)


def init_database() -> None:
    Base.metadata.create_all(bind=engine)


def reset_database_for_tests() -> None:
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def get_session() -> Generator[Session]:
    with SessionLocal() as session:
        yield session
