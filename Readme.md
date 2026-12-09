# Comic Server

Self-hosted comics, manga and e-book server. ASP.NET Core 10 Web API + Postgres, with one Expo client
app for phone, tablet and web.
The full specification is in [comic-server-spec.md](comic-server-spec.md).

## Structure

Everything the server *runs* lives in `src/`. Everything you need to *run it* stays at the root.
The Expo client app (phone, tablet, web) lives in `app/`; its web build is served by the server.

```
.
├── Dockerfile                     # Builds src/ + the web app into one runnable image
├── docker-compose.example.yaml    # Copy to docker-compose.yaml (gitignored); runs the published image
├── docker-compose.dev.yaml        # Development stack with live-reloading web app
├── .env.example                   # Copy to .env (gitignored), used by compose
├── ComicServer.sln                # Points at src/ComicServer.csproj
├── src/                    # The server
│   ├── ComicServer.csproj
│   ├── Program.cs          # Host bootstrap only
│   ├── Startup.cs          # All service/pipeline configuration
│   ├── Controllers/        # Thin REST controllers, routes under /api/v1
│   ├── Services/           # The actual logic
│   ├── Data/               # AppDbContext, EF configurations, migrations
│   ├── Models/ModelsDal/   # EF Core entities
│   ├── Models/ModelsDto/   # Request/response shapes
│   ├── Authentication/
│   └── Properties/         # launchSettings.json
└── app/                    # The client app (Expo, GPL-3.0 — parts come from Stump's app)
    ├── openapi.json        # Copy of the server's API description
    ├── orval.config.ts     # Generates src/api/generated.ts from it
    └── src/
        ├── app/            # Routes (Expo Router: file = route); most re-export a screen
        ├── screens/        # Screens shared by several routes (e.g. a book page in every tab)
        ├── api/            # Generated client + the fetch wrapper (login refresh)
        ├── components/     # components/ui = base components (from Stump); reader/, browse/
        ├── hooks/          # Data hooks (jobs, reading progress)
        ├── lib/            # Small helpers
        └── stores/         # Zustand state (login)
```

## Running

### Docker (recommended)

No need to clone the repository: the server image is published for Intel/AMD and ARM
(`ghcr.io/bymem/comic-server`).

```bash
mkdir comic-server && cd comic-server
curl -fsSL https://raw.githubusercontent.com/bymem/comic-server/main/docker-compose.example.yaml -o docker-compose.yaml
curl -fsSL https://raw.githubusercontent.com/bymem/comic-server/main/.env.example -o .env
# Fill in JWT_SECRET and POSTGRES_PASSWORD in .env, and set the media volumes in docker-compose.yaml
docker compose up -d
```

Open `http://<this machine>:8080` and follow the first-run setup. All settings the server needs to start are in
`.env` (time zone, port, secrets, database, host paths) — each one is explained in `.env.example`. The only thing
to edit in `docker-compose.yaml` is the media volumes. Everything else is configured in the app under Settings.

This starts the server and a Postgres container; the database is only reachable from the server. Database
migrations run automatically on startup. To use a reverse proxy on its own Docker network, uncomment the `proxy`
lines in `docker-compose.yaml`.

Update:

```bash
docker compose pull && docker compose up -d
```

`latest` follows the main branch; pin a version with `IMAGE_NAME=ghcr.io/bymem/comic-server:1.2` in `.env`.
Installing the web app on a phone's home screen works best over HTTPS (behind a reverse proxy with a certificate):
browsers only run the app's service worker there.

### Docker, built from source

```bash
cp .env.example .env                                # then fill in JWT_SECRET and POSTGRES_PASSWORD
cp docker-compose.example.yaml docker-compose.yaml  # then set the media volumes, and add the build: line
docker compose up -d --build
```

Updating = pull the repository, rebuild and restart. Images for both platforms are built by GitHub Actions
(`.github/workflows/docker.yml`) on every push to main and on version tags (`v1.2.3`).

### Local (dotnet)

Needs the .NET 10 SDK and a Postgres server.

```bash
cp src/appsettings.Development.json.example src/appsettings.Development.json
cd src
dotnet run --launch-profile Development     # https://localhost:6005
```

`appsettings.Development.json` is gitignored — it is where local secrets and
machine-specific overrides go.

### Database migrations

Migrations live in `src/Data/Migrations` and run automatically on startup. To add one
after changing the entities (without a local .NET SDK, through Docker):

```bash
cd src
docker run --rm -v "$PWD":/src -w /src \
  -e ApplicationSettings__JWTSecret=design-time-secret-that-is-long-enough \
  -e "ConnectionStrings__DatabaseConnection=Host=localhost;Database=x;Username=x;Password=x" \
  mcr.microsoft.com/dotnet/sdk:10.0 sh -c 'dotnet restore && dotnet tool install --global dotnet-ef --version 10.0.15 \
    && /root/.dotnet/tools/dotnet-ef migrations add <Name> -o Data/Migrations; rm -rf bin obj; chown -R 1000:1000 Data'
```

### App development

```bash
docker compose -f docker-compose.dev.yaml -p comicserver-dev up -d --build
```

Open `http://<this machine>:8095` — on a computer or a phone on the same network. Code changes in `app/`
reload in the browser. Server changes need `up -d --build server` again. Test data lives in `.dev/`
(git-ignored); set `DEV_MEDIA_PATH` to try your own comics folder. To start over (first-run setup
again), stop the stack and delete `.dev/postgres` and `.dev/config`.

After changing the API, regenerate the app's client:

```bash
curl -s localhost:18081/openapi/v1.json -o app/openapi.json
docker compose -f docker-compose.dev.yaml -p comicserver-dev exec web npm run api
```

### Useful URLs

- `/api/v1/health` — server + database check
- `/openapi/v1.json` — OpenAPI document (the app's API client is generated from it)

### Forgot a password

There's no email reset. Anyone who can run Docker on the server can set a new password from the command line:

```bash
# List the users (admins are marked)
docker exec comicserver dotnet ComicServer.dll reset-password

# New random password for one user, printed once; they're logged out on all devices
docker exec comicserver dotnet ComicServer.dll reset-password <username>
```

Log in with it and change it in Settings → Account.

## Conventions

- DAL models go in `src/Models/ModelsDal`, DTOs in `src/Models/ModelsDto`.
- `Program.cs` stays thin — configuration belongs in `Startup.cs`.
- Errors are returned as ProblemDetails; dates are UTC.
- Background jobs run on Hangfire with Postgres storage (`hangfire` schema).
