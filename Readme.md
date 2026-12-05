# Comic Server

Self-hosted comics, manga and e-book server. ASP.NET Core 10 Web API + Postgres.
The full specification is in [comic-server-spec.md](comic-server-spec.md).

## Structure

Everything the server *runs* lives in `src/`. Everything you need to *run it* stays at the root.
The Expo client app (phone, tablet, web) will live in `app/`.

```
.
├── Dockerfile                     # Builds src/ into a runnable image
├── docker-compose.example.yaml    # Copy to docker-compose.yaml (gitignored)
├── .env.example                   # Copy to .env (gitignored), used by compose
├── ComicServer.sln                # Points at src/ComicServer.csproj
└── src/                    # The server
    ├── ComicServer.csproj
    ├── Program.cs          # Host bootstrap only
    ├── Startup.cs          # All service/pipeline configuration
    ├── Controllers/        # Thin REST controllers, routes under /api/v1
    ├── Services/           # The actual logic
    ├── Data/               # AppDbContext, EF configurations, migrations
    ├── Models/ModelsDal/   # EF Core entities
    ├── Models/ModelsDto/   # Request/response shapes
    ├── Authentication/
    └── Properties/         # launchSettings.json
```

## Running

### Docker (recommended)

```bash
cp .env.example .env                                # then fill in JWT_SECRET and POSTGRES_PASSWORD
cp docker-compose.example.yaml docker-compose.yaml  # then set the media volumes for this host
docker compose up -d --build
```

All settings the server needs to start are in `.env` (time zone, port, secrets,
database, host paths, network) — each one is explained in `.env.example`. The only
thing to edit in `docker-compose.yaml` is the media volumes. Everything else is
configured in the app under Settings.

This starts the server and a Postgres container. The server joins the external
`proxy` network for nginx; the database is only reachable from the server.
Database migrations run automatically on startup. Updating = rebuild and restart.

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

### Useful URLs

- `/api/v1/health` — server + database check
- `/openapi/v1.json` — OpenAPI document (the app's API client is generated from it)

## Conventions

- DAL models go in `src/Models/ModelsDal`, DTOs in `src/Models/ModelsDto`.
- `Program.cs` stays thin — configuration belongs in `Startup.cs`.
- Errors are returned as ProblemDetails; dates are UTC.
- Background jobs run on Hangfire with Postgres storage (`hangfire` schema).
