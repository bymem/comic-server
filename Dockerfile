FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS base
# Npgsql loads the GSSAPI library on connect; without it every start logs a libgssapi_krb5 error
RUN apt-get update -yq \
    && apt-get install -yq --no-install-recommends libgssapi-krb5-2 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
EXPOSE 80

# The web app (Expo, app/) — the server serves it from wwwroot
FROM node:22-slim AS web
WORKDIR /app
COPY app/package.json app/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY app/ ./
RUN npx expo export --platform web --output-dir dist

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
# Restore first so the NuGet layer is cached independently of the source
COPY ["src/ComicServer.csproj", "src/"]
# linux-x64: only the Linux native libraries (SkiaSharp, PDFium) end up in the image
RUN dotnet restore "src/ComicServer.csproj" -r linux-x64
COPY src/ src/
WORKDIR /src/src
RUN dotnet publish "ComicServer.csproj" -c Release -r linux-x64 --self-contained false -o /app/publish --no-restore

FROM base AS final
ENV LANG=C.UTF-8
ENV LC_ALL=C.UTF-8
WORKDIR /app
COPY --from=build /app/publish .
COPY --from=web /app/dist ./wwwroot
ENTRYPOINT ["dotnet", "ComicServer.dll"]
