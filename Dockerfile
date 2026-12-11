FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS base
# Npgsql loads the GSSAPI library on connect; without it every start logs a libgssapi_krb5 error
RUN apt-get update -yq \
    && apt-get install -yq --no-install-recommends libgssapi-krb5-2 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# The web app and API (.NET listens on 8080 unless ASPNETCORE_URLS says otherwise)
EXPOSE 8080

# Multi-platform (linux/amd64, linux/arm64): the web app and the server are built on the build machine's own
# platform and only compiled for the target, so no slow emulation; just the final image is the target's.

# The web app (Expo, app/) — the server serves it from wwwroot; the same files for every platform
FROM --platform=$BUILDPLATFORM node:22-slim AS web
WORKDIR /app
COPY app/package.json app/package-lock.json app/.npmrc ./
RUN npm ci --no-audit --no-fund
COPY app/ ./
RUN npx expo export --platform web --output-dir dist

FROM --platform=$BUILDPLATFORM mcr.microsoft.com/dotnet/sdk:10.0 AS build
# Set by Docker: amd64 or arm64, which .NET calls x64 and arm64
ARG TARGETARCH
WORKDIR /src
# Restore first so the NuGet layer is cached independently of the source
COPY ["src/ComicServer.csproj", "src/"]
# One runtime: only that platform's native libraries (SkiaSharp, PDFium) end up in the image
RUN dotnet restore "src/ComicServer.csproj" -r linux-$(echo "$TARGETARCH" | sed 's/amd64/x64/')
COPY src/ src/
WORKDIR /src/src
RUN dotnet publish "ComicServer.csproj" -c Release -r linux-$(echo "$TARGETARCH" | sed 's/amd64/x64/') --self-contained false -o /app/publish --no-restore

FROM base AS final
ENV LANG=C.UTF-8
ENV LC_ALL=C.UTF-8
WORKDIR /app
COPY --from=build /app/publish .
COPY --from=web /app/dist ./wwwroot
ENTRYPOINT ["dotnet", "ComicServer.dll"]
