FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

# Run as an unprivileged user: a bug in upload parsing or docs writing should
# not hand out root inside the container. /app/projects holds uploaded
# datasets (PROJECTS_ROOT in docker-compose), so it must be writable by it.
RUN useradd --system --uid 10001 --home-dir /app --shell /usr/sbin/nologin dataforge \
    && mkdir -p /app/projects \
    && chown -R dataforge:dataforge /app/projects
USER dataforge

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
