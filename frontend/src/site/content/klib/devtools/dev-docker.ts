import { defineConceptNote } from "../../../lib/klib/types";

/** C4 (devtools). Short visual entry point; the hands-on lesson is Daily e155. */
export default defineConceptNote({
  version: 1,
  id: "dev-docker",
  subject: "devtools",
  category: "Containers",
  title: "Docker: images, Dockerfiles, layers and containers",
  difficulty: "Beginner",
  summary: "Docker packages an application and everything it needs into an image built from a Dockerfile, then runs that image as isolated containers with their own ports, volumes and environment.",
  keywords: ["docker", "dockerfile", "image", "container", "layer", "build cache", "volume", "port mapping", "docker compose", "registry"],
  tags: ["docker", "containers", "devops"],
  estMinutes: 18,
  topics: ["dev-docker"],
  prerequisites: ["day:d029"],
  related: ["day:e155", "note:cloud-compute", "note:airflow-architecture", "klib:dev-deployment", "klib:dev-postgresql-server"],
  status: "published",
  covers: { notes: ["cloud-compute"] },

  learn: [
    "The difference between an image (a read-only template) and a container (a running instance of it).",
    "What the common Dockerfile instructions do and which ones create filesystem layers.",
    "How the build cache decides which steps to re-run, and how instruction order makes builds fast or slow.",
    "How volumes, published ports and environment variables connect a container to the outside world.",
    "How Docker Compose describes several containers (an app and its database) in one file.",
  ],
  definition:
    "**Docker** is a tool for building and running **containers**: isolated processes that see their own filesystem, network and environment. A **Dockerfile** lists the steps to build an **image**, a read-only stack of filesystem **layers** plus metadata (default command, ports, environment). `docker run` starts a **container** from an image by adding a thin writable layer on top.",
  why:
    "\"It works on my machine\" happens because machines differ: Python versions, system libraries, environment variables. An image freezes the operating-system userland, runtime, dependencies and code into one artifact that runs the same way on a laptop, a CI runner and a production server. It also lets you start throwaway services (a PostgreSQL for tests) in seconds without installing them.",
  analogy:
    "A Dockerfile is a recipe, an image is a batch of identical sealed meal boxes made from it, and a container is one box opened and being eaten. Opening a box never changes the recipe or the other boxes.",
  howItWorks: [
    {
      heading: "Build: Dockerfile to image",
      blocks: [
        { type: "prose", md: "`docker build` reads the Dockerfile top to bottom. `FROM` picks a base image. `RUN`, `COPY` and `ADD` each add a filesystem layer; instructions such as `ENV`, `WORKDIR`, `EXPOSE`, `USER` and `CMD` only record metadata. The finished image gets a name and tag, such as `shop-api:1.4.0`." },
        { type: "callout", tone: "tip", title: "Exclude what the image does not need", md: "A `.dockerignore` file keeps `.git`, virtual environments, local `.env` files and caches out of the build context. That keeps images small, keeps secrets out of layers and avoids needless cache misses." },
      ],
    },
    {
      heading: "The build cache",
      blocks: [
        { type: "prose", md: "Before running a step, Docker checks whether it already has a layer for the **same instruction on top of the same parent layer**. For `COPY` and `ADD` it also compares the checksums of the copied files. For `RUN` it compares only the command text, not what the command would download. Once one step misses the cache, **every step after it is rebuilt**." },
        { type: "bullets", style: "arrow", items: ["Put steps that rarely change first (base image, system packages, dependency install).", "Copy only the dependency file (`requirements.txt`) before installing, and the rest of the code after.", "Use multi-stage builds to compile in one stage and copy only the result into a small runtime stage."] },
      ],
    },
    {
      heading: "Run: image to container",
      blocks: [
        { type: "prose", md: "`docker run` creates a container with its own writable layer. Anything the process writes there is **lost when the container is removed**. Data that must survive goes in a **volume** (managed by Docker) or a **bind mount** (a host folder). `-p 8080:8000` publishes container port 8000 on host port 8080; `EXPOSE` in a Dockerfile only documents a port and publishes nothing. `-e KEY=value` sets environment variables, the usual way to pass configuration." },
      ],
    },
    {
      heading: "Compose: several containers as one application",
      blocks: [
        { type: "prose", md: "A `compose.yaml` file declares **services** (containers), their images or build folders, ports, volumes, environment and dependencies. `docker compose up` creates a private network where each service is reachable by its **service name** as a hostname, so the app connects to `db:5432`, not `localhost`." },
        { type: "callout", tone: "warning", title: "Started is not ready", md: "`depends_on` only orders container start-up. A database container can be running before it accepts connections. Add a `healthcheck` and `depends_on: { db: { condition: service_healthy } }`, or retry the connection in the app." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "architecture",
        title: "From Dockerfile to running containers",
        desc: "At build time a Dockerfile and the build context become an image made of layers. The image is pushed to a registry. At run time a host pulls the image and starts two containers, each with its own writable layer; one container mounts a named volume and publishes a port.",
        provenance: "conceptual",
        direction: "right",
        groups: [
          { id: "build", label: "Build time (docker build)", tone: "definition" },
          { id: "registry", label: "Registry", tone: "advanced", style: "dashed" },
          { id: "run", label: "Run time (docker run / compose up)", tone: "result" },
        ],
        nodes: [
          { id: "dockerfile", label: "Dockerfile", sub: "FROM, COPY, RUN, CMD", shape: "doc", group: "build" },
          { id: "context", label: "Build context", sub: "project files minus .dockerignore", shape: "doc", group: "build" },
          { id: "image", label: "Image shop-api:1.4.0", sub: "read-only layers + metadata", shape: "box", tone: "definition", group: "build" },
          { id: "reg", label: "Registry", sub: "push / pull by name:tag", shape: "db", group: "registry" },
          { id: "c1", label: "Container 1", sub: "image + writable layer", shape: "service", tone: "result", group: "run" },
          { id: "c2", label: "Container 2", sub: "same image, own state", shape: "service", tone: "result", group: "run" },
          { id: "vol", label: "Named volume", sub: "survives docker rm", shape: "db", group: "run" },
          { id: "port", label: "Host port 8080", sub: "-p 8080:8000", shape: "pill", group: "run" },
        ],
        edges: [
          { from: "dockerfile", to: "image", label: "build" },
          { from: "context", to: "image", label: "COPY" },
          { from: "image", to: "reg", label: "push" },
          { from: "reg", to: "c1", label: "pull + run" },
          { from: "reg", to: "c2", label: "pull + run" },
          { from: "vol", to: "c1", label: "mounted", style: "dashed" },
          { from: "port", to: "c1", label: "published", style: "dashed" },
        ],
        steps: [
          { label: "Step 1: the Dockerfile and build context are built into an image", show: ["dockerfile", "context", "image"] },
          { label: "Step 2: the image is pushed to a registry", show: ["reg"] },
          { label: "Step 3: hosts pull it and start containers from the same image", show: ["c1", "c2"] },
          { label: "Step 4: volumes keep data and published ports let traffic in", show: ["vol", "port"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "Image vs container",
      columns: [{ title: "Image", tone: "definition" }, { title: "Container", tone: "result" }],
      rows: [
        { label: "What it is", cells: ["A read-only template: layers + metadata", "A running (or stopped) instance of an image"] },
        { label: "Created by", cells: ["`docker build` or `docker pull`", "`docker run` / `docker compose up`"] },
        { label: "Changes", cells: ["Never; a new build makes a new image", "Writes go to its own writable layer"] },
        { label: "How many", cells: ["One per version (`name:tag`)", "Any number from the same image"] },
        { label: "Removed with", cells: ["`docker image rm`", "`docker rm` (its writable layer is deleted)"] },
      ],
    },
  ],
  syntax: {
    lang: "bash",
    template: "docker run {flags} {image} {command}",
    parts: [
      { key: "flags", label: "flags", md: "`-d` run in the background, `--name api`, `-p HOST:CONTAINER` publish a port, `-v volume:/path` mount storage, `-e KEY=value` set an environment variable, `--rm` delete the container when it stops.", optional: true },
      { key: "image", label: "image", md: "`name:tag`, for example `postgres:18`. Without a tag Docker uses `latest`, which is only a tag name, not a promise of the newest version." },
      { key: "command", label: "command", md: "Overrides the image's default `CMD`.", optional: true, tone: "advanced" },
    ],
  },
  examples: [
    {
      title: "A cache-friendly Dockerfile for a Python web API",
      lang: "dockerfile",
      code: `FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN useradd --create-home appuser
USER appuser

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]`,
      run: "none",
      outputNote: "Illustrative: Docker is not available where DataForge checks examples. Building it needs Docker installed, a `requirements.txt` (listing fastapi and uvicorn) and an `app/main.py` next to the Dockerfile; run `docker build -t shop-api:1.0 .` in that folder.",
      walkthrough: [
        { lines: [1, 1], md: "`FROM` picks a small official Python base image. Pin the version tag so rebuilds use the same runtime." },
        { lines: [2, 3], md: "`WORKDIR` sets (and creates) the working folder; `ENV` sets environment variables baked into the image. Both are configuration steps that add no files of their own (`WORKDIR` may create an empty directory)." },
        { lines: [5, 6], md: "Copy **only** the dependency list, then install. These layers stay cached until `requirements.txt` changes, so editing code does not reinstall packages." },
        { lines: [8, 8], md: "Copy the rest of the source last: this is the step that changes on almost every build." },
        { lines: [9, 10], md: "Create and switch to a non-root user, so a compromised process has fewer rights inside the container." },
        { lines: [12, 13], md: "`EXPOSE` documents the port (it does not publish it). `CMD` in exec (JSON array) form is the default process; binding to `0.0.0.0` makes it reachable from outside the container." },
      ],
    },
    {
      title: "Compose: an API and its PostgreSQL database",
      lang: "yaml",
      code: `services:
  db:
    image: postgres:18
    environment:
      POSTGRES_USER: shop
      POSTGRES_PASSWORD: dev-only-password
      POSTGRES_DB: shop
    volumes:
      - pgdata:/var/lib/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U shop -d shop"]
      interval: 5s
      retries: 10

  api:
    build: .
    ports:
      - "8080:8000"
    environment:
      DATABASE_URL: postgresql://shop:dev-only-password@db:5432/shop
    depends_on:
      db:
        condition: service_healthy

volumes:
  pgdata:`,
      run: "none",
      outputNote: "Illustrative: needs Docker with the Compose plugin; run `docker compose up --build` in the folder that holds this `compose.yaml` and the Dockerfile above. The inline password is for local development only; real environments inject secrets.",
      walkthrough: [
        { lines: [1, 7], md: "Service `db` runs the official PostgreSQL 18 image. The image reads `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB` on first start to create the role and database." },
        { lines: [8, 9], md: "The named volume `pgdata` holds the database files, so `docker compose down` followed by `up` keeps the data. (PostgreSQL 18 images keep data under `/var/lib/postgresql`; check the image documentation for the version you use.)" },
        { lines: [10, 13], md: "The health check runs `pg_isready` until the server accepts connections." },
        { lines: [15, 18], md: "Service `api` is built from the local Dockerfile and published on host port 8080." },
        { lines: [19, 20], md: "The connection string uses the **service name** `db` as the host: Compose's network resolves it to the database container." },
        { lines: [21, 23], md: "The API starts only after the database reports healthy, not merely started." },
        { lines: [25, 26], md: "Top-level `volumes` declares the named volume Docker manages." },
      ],
    },
    {
      title: "A model of the build cache: why instruction order matters",
      lang: "python",
      code: `# A model of Docker's layer cache, not Docker itself: a step is reused only when
# its instruction, its inputs and the layer below it are all unchanged.
import hashlib

def build(label, steps, cache):
    print(label)
    parent = "scratch"
    for instruction, inputs in steps:
        key = hashlib.sha256(f"{parent}|{instruction}|{inputs}".encode()).hexdigest()
        print("  CACHED" if key in cache else "  BUILD ", instruction)
        cache.add(key)
        parent = key

reqs = "pandas==2.3.3"

def copy_all_first(app):
    return [("FROM python:3.12-slim", ""),
            ("COPY . /app", reqs + app),
            ("RUN pip install -r requirements.txt", "")]

def deps_first(app):
    return [("FROM python:3.12-slim", ""),
            ("COPY requirements.txt /app/", reqs),
            ("RUN pip install -r requirements.txt", ""),
            ("COPY . /app", reqs + app)]

for order in (copy_all_first, deps_first):
    cache = set()
    build(f"{order.__name__}, first build:", order("v1"), cache)
    build(f"{order.__name__}, after editing app code:", order("v2"), cache)`,
      run: "cpython",
      output: {
        kind: "text",
        text: `copy_all_first, first build:
  BUILD  FROM python:3.12-slim
  BUILD  COPY . /app
  BUILD  RUN pip install -r requirements.txt
copy_all_first, after editing app code:
  CACHED FROM python:3.12-slim
  BUILD  COPY . /app
  BUILD  RUN pip install -r requirements.txt
deps_first, first build:
  BUILD  FROM python:3.12-slim
  BUILD  COPY requirements.txt /app/
  BUILD  RUN pip install -r requirements.txt
  BUILD  COPY . /app
deps_first, after editing app code:
  CACHED FROM python:3.12-slim
  CACHED COPY requirements.txt /app/
  CACHED RUN pip install -r requirements.txt
  BUILD  COPY . /app`,
      },
      walkthrough: [
        { lines: [1, 2], md: "This Python script is a teaching model of the cache rule, executed in CPython. It does not call Docker." },
        { lines: [5, 12], md: "Each step's cache key combines the parent layer, the instruction and its file inputs. Chaining `parent = key` reproduces the real rule: a miss changes every later key." },
        { lines: [16, 19], md: "Copying the whole project first means any code edit changes the `COPY` inputs, so the expensive `pip install` after it rebuilds too." },
        { lines: [21, 25], md: "Copying `requirements.txt` first isolates dependency installation; only the final `COPY . /app` changes when code changes." },
        { lines: [27, 30], md: "Each ordering starts from an empty cache and is built twice: once, then again after an app-code edit (`v1` to `v2`), reusing the first build's cache. The output shows `pip install` re-running only in the first ordering." },
      ],
    },
    {
      title: "Everyday commands",
      lang: "bash",
      code: `docker build -t shop-api:1.0 .
docker image ls shop-api
docker run -d --name api -p 8080:8000 -e LOG_LEVEL=INFO shop-api:1.0
docker ps
docker logs -f api
docker exec -it api sh
docker stop api && docker rm api
docker volume ls`,
      run: "none",
      outputNote: "Illustrative: requires a local Docker Engine. Output (container ids, sizes, times) differs on every machine, so none is shown.",
      walkthrough: [
        { lines: [1, 2], md: "Build an image from the Dockerfile in `.` and tag it; list local images with that name." },
        { lines: [3, 4], md: "Start a detached container named `api`, publish port 8000 as host port 8080 and set an environment variable; `docker ps` lists running containers." },
        { lines: [5, 6], md: "Follow the container's stdout/stderr, or open a shell inside it to inspect files and processes." },
        { lines: [7, 8], md: "Stop and remove the container (its writable layer is deleted); volumes are kept until removed explicitly." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Copying all code before installing dependencies",
      wrong: { lang: "dockerfile", code: "COPY . .\nRUN pip install -r requirements.txt" },
      right: { lang: "dockerfile", code: "COPY requirements.txt .\nRUN pip install -r requirements.txt\nCOPY . ." },
      why: "Any code change invalidates the `COPY . .` layer and every layer after it, so dependencies reinstall on every build.",
    },
    {
      title: "Keeping data in the container's own filesystem",
      wrong: { md: "Running `postgres:18` without a volume, then `docker rm` the container during an upgrade." },
      right: { md: "Mount a named volume (or bind mount) at the image's data directory so the data outlives any container." },
      why: "The writable layer belongs to one container and is deleted with it.",
    },
    {
      title: "Connecting to localhost from another container",
      wrong: { lang: "text", code: "DATABASE_URL=postgresql://shop:pw@localhost:5432/shop" },
      right: { lang: "text", code: "DATABASE_URL=postgresql://shop:pw@db:5432/shop" },
      why: "Inside a container, `localhost` is that container itself. On a Compose network other services are reached by service name.",
    },
    {
      title: "Baking secrets into the image",
      wrong: { lang: "dockerfile", code: "ENV DB_PASSWORD=pr0d-secret\nCOPY .env ." },
      right: { md: "Pass secrets at run time (environment from the platform's secret store, or Docker/Compose secrets) and list `.env` in `.dockerignore`." },
      why: "Anyone who can pull the image can read every layer and its metadata, including `ENV` values and copied files, even if a later step deletes them.",
    },
  ],
  whenToUse: [
    "You need the same runtime on developer laptops, CI and servers.",
    "You want throwaway dependencies for development and tests (PostgreSQL, Redis) without installing them on the host.",
    "You deploy to a platform that runs container images (managed container services, Kubernetes).",
  ],
  whenNotToUse: [
    "A tiny script that only you run and that has no system dependencies: a virtual environment is simpler.",
    "As a security boundary for untrusted code on its own: containers share the host kernel, so treat them as process isolation, not a virtual machine.",
  ],
  interview: [
    { q: "What is the difference between an image and a container?", a: "An image is an immutable template: a stack of read-only layers plus metadata such as the default command. A container is a running or stopped instance of an image with its own writable layer, network identity and process. Many containers can run from one image.", level: "Beginner" },
    { q: "How does the Docker build cache work, and how do you keep builds fast?", a: "Each instruction is checked against an existing layer built from the same parent with the same instruction (and, for COPY/ADD, the same file checksums). The first miss rebuilds that step and all later steps. Order steps from least to most frequently changing: base image, system packages, dependency file and install, then application code. Use `.dockerignore` and multi-stage builds.", level: "Intermediate" },
    { q: "CMD vs ENTRYPOINT?", a: "`ENTRYPOINT` sets the executable that always runs; `CMD` gives default arguments (or the default command when there is no entrypoint). Arguments to `docker run IMAGE ...` replace `CMD`, not `ENTRYPOINT`. Prefer the exec (JSON array) form so the process receives signals directly.", level: "Intermediate" },
    { q: "Why might the app container fail to connect even though depends_on lists the database?", a: "`depends_on` controls start order only. The database may still be initializing. Use a health check with `condition: service_healthy`, and make the app retry connections anyway, because databases also restart in production.", level: "Intermediate" },
    { q: "Volume vs bind mount?", a: "A named volume is storage created and managed by Docker, independent of host paths, good for database data. A bind mount maps a specific host directory into the container, good for live-editing source code in development.", level: "Beginner" },
  ],
  deeperReading: [
    { entryId: "day:e155", label: "Daily e155: Docker basics, PostgreSQL in a container (hands-on)", href: "/daily/engineer/day/155" },
    { entryId: "note:cloud-compute", label: "Theory note: cloud compute (where container images run)", href: "/notes/cloud-compute" },
    { entryId: "note:airflow-architecture", label: "Theory note: Airflow architecture (a multi-container system)", href: "/notes/airflow-architecture" },
  ],
  practice: [
    { kind: "daily", ref: "e155", href: "/daily/engineer/day/155", label: "Daily e155: Docker basics" },
    { kind: "project", ref: "end-to-end-pipeline", href: "/projects-lab/end-to-end-pipeline", label: "Project: end-to-end pipeline" },
    { kind: "project", ref: "airflow-etl-pipeline", href: "/projects-lab/airflow-etl-pipeline", label: "Project: Airflow ETL pipeline" },
  ],
  revision: [
    "Dockerfile = recipe; image = read-only layers + metadata; container = image + writable layer.",
    "`RUN`, `COPY`, `ADD` make layers; a cache miss rebuilds that step and every step after it.",
    "Copy the dependency file and install before copying the code.",
    "Container files vanish on `docker rm`; persistent data goes in volumes.",
    "`-p host:container` publishes; `EXPOSE` only documents.",
    "In Compose, services reach each other by service name; `depends_on` is start order, not readiness.",
  ],
  keyTerms: [
    { term: "Layer", md: "A read-only filesystem diff produced by one build step; layers are shared between images that have them in common." },
    { term: "Build context", md: "The files sent to the builder (the folder passed to `docker build`, minus `.dockerignore` entries)." },
    { term: "Registry", md: "A server that stores images by repository name and tag, for pushing and pulling." },
    { term: "Multi-stage build", md: "A Dockerfile with several `FROM` stages where only selected files are copied into the final image." },
  ],
  references: [
    "Docker documentation: Dockerfile reference",
    "Docker documentation: Build cache",
    "Docker documentation: Volumes",
    "Docker documentation: Compose file reference",
    "Docker Hub: postgres official image documentation",
  ],
});
