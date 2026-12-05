FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS base
RUN apt-get update -yq \
    && apt-get install -yq libgdiplus
WORKDIR /app
EXPOSE 80

FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
RUN apt-get update -yq \
    && apt-get install -yq curl gnupg libgdiplus \
    && curl -sL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get install -yq nodejs \
    && npm install --global yarn
WORKDIR /src
# Restore first so the NuGet layer is cached independently of the source
COPY ["src/BaseProject.csproj", "src/"]
RUN dotnet restore "src/BaseProject.csproj"
COPY src/ src/
WORKDIR /src/src
RUN dotnet publish "BaseProject.csproj" -c Release -o /app/publish

FROM base AS final
ENV LANG=C.UTF-8
ENV LC_ALL=C.UTF-8
WORKDIR /app
COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "BaseProject.dll"]
