using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using PrimeHomes.API.Data;
using PrimeHomes.API.Services;

var builder = WebApplication.CreateBuilder(args);

// 1. Database Configuration (PostgreSQL)
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString));

// 2. CORS Policy for React Frontend
var corsPolicy = "AllowReactApp";
builder.Services.AddCors(options =>
{
    options.AddPolicy(corsPolicy, policy =>
    {
        policy.WithOrigins("http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000")
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

// 3. JWT Authentication Configuration
var jwtSecret = builder.Configuration["Jwt:Secret"] ?? "PrimeHomesSuperSecretKey2026SecureJwtAuthenticationKey999!";
var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "PrimeHomesAPI";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "PrimeHomesClient";

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.RequireHttpsMetadata = false;
    options.SaveToken = true;
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret)),
        ValidateIssuer = true,
        ValidIssuer = jwtIssuer,
        ValidateAudience = true,
        ValidAudience = jwtAudience,
        ClockSkew = TimeSpan.Zero
    };
});

builder.Services.AddAuthorization();

// 4. Controllers & JSON Options
builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles;
    });

// 5. Swagger
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

// 6. Ollama HTTP Client & Application Services
var ollamaBaseUrl = builder.Configuration["Ollama:BaseUrl"] ?? "http://localhost:11434/";
builder.Services.AddHttpClient<IOllamaService, OllamaService>(client =>
{
    client.BaseAddress = new Uri(ollamaBaseUrl);
    client.Timeout = TimeSpan.FromSeconds(60);
});

builder.Services.AddScoped<IJwtService, JwtService>();
builder.Services.AddHttpClient<IGeolocationService, GeolocationService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(15);
});
builder.Services.AddHttpClient<IWebProductSearchService, WebProductSearchService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(15);
});
builder.Services.AddScoped<IAIOrderService, AIOrderService>();
builder.Services.AddScoped<IAIService, AIService>();

var app = builder.Build();

// Auto-migrate & seed PostgreSQL database on startup
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    try
    {
        await db.Database.EnsureCreatedAsync();
        
        try
        {
            await db.Database.ExecuteSqlRawAsync(@"
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""PickupAddress"" text;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""PickupLatitude"" double precision;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""PickupLongitude"" double precision;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""DeliveryLatitude"" double precision;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""DeliveryLongitude"" double precision;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""DistanceKm"" double precision;
            ");
        }
        catch
        {
            // Column addition fallback
        }
        
        // Seed initial demo user if none exists
        if (!await db.Users.AnyAsync(u => u.Username == "demo"))

        {
            db.Users.Add(new PrimeHomes.API.Models.User
            {
                Username = "demo",
                Email = "demo@primehomes.com",
                FullName = "Demo Customer",
                PasswordHash = BCrypt.Net.BCrypt.HashPassword("Demo123!"),
                Role = "User",
                CreatedAt = DateTime.UtcNow
            });
            await db.SaveChangesAsync();
        }
    }
    catch (Exception ex)
    {
        var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
        logger.LogError(ex, "An error occurred while initializing the PostgreSQL database.");
    }
}

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCors(corsPolicy);

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();