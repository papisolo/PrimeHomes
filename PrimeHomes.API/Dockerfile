FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY ["PrimeHomes.API.csproj", "./"]
RUN dotnet restore "PrimeHomes.API.csproj"

COPY . .
RUN dotnet publish "PrimeHomes.API.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app

COPY --from=build /app/publish .

EXPOSE 10000
ENTRYPOINT sh -c "ASPNETCORE_URLS=http://0.0.0.0:${PORT:-10000} dotnet PrimeHomes.API.dll"
