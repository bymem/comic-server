# Base Project

ASP.NET Core 9 (Web API) + Angular SPA starting point.

## Structure

Everything that *runs* lives in `src/`. Everything you need to *run it* stays at the root.

```
.
├── Dockerfile                     # Builds src/ into a runnable image
├── docker-compose.example.yaml    # Copy to docker-compose.yaml (gitignored)
├── .env.example                   # Copy to .env (gitignored), used by compose
├── BaseProject.sln                # Points at src/BaseProject.csproj
└── src/                    # The application
    ├── BaseProject.csproj
    ├── Program.cs          # Host bootstrap only
    ├── Startup.cs          # All service/pipeline configuration
    ├── Controllers/
    ├── Services/
    ├── Authentication/
    ├── Properties/         # launchSettings.json
    └── ClientApp/          # Angular frontend
```

## Running

### Local (dotnet)

```bash
cp src/appsettings.Development.json.example src/appsettings.Development.json
cd src
dotnet run --launch-profile Development     # https://localhost:6005
```

`appsettings.Development.json` is gitignored — it is where local secrets and
machine-specific overrides go.

The build restores the Angular dependencies with `yarn` on first run, so Node.js
and Yarn need to be installed.

### Docker

```bash
cp .env.example .env                                # then fill in the values
cp docker-compose.example.yaml docker-compose.yaml  # then adjust for this host
docker compose up --build                           # http://localhost:8080
```

`docker-compose.yaml` is gitignored, so per-server tweaks (ports, volumes) stay
local and never conflict between environments.

## Conventions

- DAL models go in `src/Models/ModelsDal`, DTOs in `src/Models/ModelsDto`.
- `Program.cs` stays thin — configuration belongs in `Startup.cs`.
- Angular templates use the new control flow syntax (`@if` / `@else`), not `*ngIf`.
