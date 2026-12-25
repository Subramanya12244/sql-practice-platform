"""DataForge (formerly SQL Practice Platform) — FastAPI application entrypoint."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.routes import router
from app.api.import_routes import import_router, data_router
from app.api.project_routes import project_router
from app.api.git_routes import git_router
from app.config import get_settings
from app.database.init_db import init_app_db
from app.security import WriteGuardMiddleware


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_app_db()
    yield


settings = get_settings()

app = FastAPI(
    title="DataForge API",
    description="SQL interview practice and Git Practice Lab.",
    version="1.1.0",
    lifespan=lifespan,
)

# Middleware added last runs first. Request order is therefore:
# TrustedHost (reject unknown Host headers) -> CORS -> WriteGuard -> routes.
app.add_middleware(
    WriteGuardMiddleware,
    trusted_origins=settings.trusted_write_origin_set,
    max_multipart_bytes=settings.max_request_body_bytes,
    max_other_bytes=settings.max_json_body_mb * 1024 * 1024,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.allowed_host_list)

app.include_router(router)
app.include_router(import_router)
app.include_router(data_router)
app.include_router(project_router)
app.include_router(git_router)


@app.get("/health")
async def health():
    return {"status": "ok"}
