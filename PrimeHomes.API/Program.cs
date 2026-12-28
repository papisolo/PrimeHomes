using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using PrimeHomes.API.Data;
using PrimeHomes.API.Services;

var builder = WebApplication.CreateBuilder(args);

// 1. Database Configuration (PostgreSQL - supports ConnectionStrings:DefaultConnection or Render/Cloud DATABASE_URL)
static string ResolveConnectionString(IConfiguration configuration)
{
    var databaseUrl = Environment.GetEnvironmentVariable("DATABASE_URL");
    if (!string.IsNullOrWhiteSpace(databaseUrl) &&
        (databaseUrl.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) ||
         databaseUrl.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase)))
    {
        var uri = new Uri(databaseUrl);
        var userInfo = uri.UserInfo.Split(':', 2);
        var npgsqlBuilder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = uri.AbsolutePath.TrimStart('/'),
            Username = Uri.UnescapeDataString(userInfo[0]),
            Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty,
            SslMode = SslMode.Require
        };
        return npgsqlBuilder.ConnectionString;
    }

    return configuration.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("PostgreSQL connection string is not configured.");
}

var connectionString = ResolveConnectionString(builder.Configuration);
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString));

// 2. CORS Policy (strict configured origins in Production; permissive for LAN/Expo/Vite in Development)
var corsPolicy = "AllowReactApp";
var configuredOriginsRaw = builder.Configuration["Cors:AllowedOrigins"]
    ?? Environment.GetEnvironmentVariable("CORS_ALLOWED_ORIGINS")
    ?? string.Empty;
var frontendUrl = builder.Configuration["App:FrontendUrl"]
    ?? Environment.GetEnvironmentVariable("FRONTEND_URL");

var allowedOrigins = configuredOriginsRaw
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
    .Concat(string.IsNullOrWhiteSpace(frontendUrl) ? Array.Empty<string>() : new[] { frontendUrl.Trim().TrimEnd('/') })
    .Select(o => o.TrimEnd('/'))
    .Distinct(StringComparer.OrdinalIgnoreCase)
    .ToHashSet(StringComparer.OrdinalIgnoreCase);

builder.Services.AddCors(options =>
{
    options.AddPolicy(corsPolicy, policy =>
    {
        if (builder.Environment.IsDevelopment())
        {
            policy.SetIsOriginAllowed(_ => true)
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        }
        else
        {
            policy.SetIsOriginAllowed(origin =>
            {
                if (string.IsNullOrWhiteSpace(origin)) return true; // Mobile native clients
                var normalized = origin.TrimEnd('/');
                if (allowedOrigins.Contains(normalized)) return true;
                if (Uri.TryCreate(normalized, UriKind.Absolute, out var uri) &&
                    uri.Host.EndsWith(".onrender.com", StringComparison.OrdinalIgnoreCase))
                {
                    return true;
                }
                return false;
            })
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
        }
    });
});

// 3. JWT Authentication Configuration
const string SampleJwtSecret = "PrimeHomesSuperSecretKey2026SecureJwtAuthenticationKey999!";
var jwtSecret = builder.Configuration["Jwt:Secret"]
    ?? Environment.GetEnvironmentVariable("JWT_SECRET");
if (string.IsNullOrWhiteSpace(jwtSecret))
{
    jwtSecret = SampleJwtSecret;
}

if (!builder.Environment.IsDevelopment() &&
    (string.Equals(jwtSecret, SampleJwtSecret, StringComparison.Ordinal) || jwtSecret.Length < 32))
{
    throw new InvalidOperationException(
        "Production startup blocked: configure a strong 32+ character JWT secret via Jwt__Secret or JWT_SECRET.");
}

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
    var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret))
    {
        KeyId = "primehomes-key"
    };
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = key,
        IssuerSigningKeys = new[] { key },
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

// 6. Cost-Effective AI Provider (Gemini default / OpenAICompatible / Ollama) & Application Services
builder.Services.AddHttpClient<ILlmService, ConfigurableLlmService>(client =>
{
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
builder.Services.AddHttpClient<IOrderAlertService, OrderAlertService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(15);
});
builder.Services.AddScoped<IOrderVerificationService, OrderVerificationService>();
builder.Services.AddScoped<IVisualSearchService, VisualSearchService>();
builder.Services.AddHttpClient<IPaystackService, PaystackService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(30);
});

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
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""PaymentStatus"" text DEFAULT 'Pending';
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""PaymentReference"" text;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""PaymentMethod"" text;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""PaidAt"" timestamp with time zone;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""VerificationStatus"" text NOT NULL DEFAULT 'PendingProof';
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""PreDispatchPhotoBase64"" text;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""PreDispatchConfidence"" double precision;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""PreDispatchAiNotes"" text;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""DispatchVerifiedAt"" timestamp with time zone;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""DeliveryPin"" text;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""DeliveryProofPhotoBase64"" text;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""DisputeReason"" text;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""DisputeAiVerdict"" text;
                ALTER TABLE ""Orders"" ADD COLUMN IF NOT EXISTS ""EscrowStatus"" text NOT NULL DEFAULT 'Pending';

                ALTER TABLE ""OrderItems"" ADD COLUMN IF NOT EXISTS ""VendorId"" integer;
                ALTER TABLE ""OrderItems"" ADD COLUMN IF NOT EXISTS ""ReferenceImageUrl"" text;
                ALTER TABLE ""OrderItems"" ADD COLUMN IF NOT EXISTS ""SpecificationsJson"" text;

                ALTER TABLE ""Vendors"" ADD COLUMN IF NOT EXISTS ""ImageUrl"" text;
                ALTER TABLE ""Vendors"" ADD COLUMN IF NOT EXISTS ""SpecificationsJson"" text;
                ALTER TABLE ""Vendors"" ADD COLUMN IF NOT EXISTS ""TotalFulfilledOrders"" integer NOT NULL DEFAULT 0;
                ALTER TABLE ""Vendors"" ADD COLUMN IF NOT EXISTS ""VerifiedMatchOrders"" integer NOT NULL DEFAULT 0;
                ALTER TABLE ""Vendors"" ADD COLUMN IF NOT EXISTS ""MismatchReportsCount"" integer NOT NULL DEFAULT 0;
                ALTER TABLE ""Vendors"" ADD COLUMN IF NOT EXISTS ""ExactMatchRate"" double precision NOT NULL DEFAULT 100.0;

                CREATE TABLE IF NOT EXISTS ""Vendors"" (
                    ""Id"" serial PRIMARY KEY,
                    ""VendorName"" text NOT NULL,
                    ""StoreName"" text NOT NULL,
                    ""Address"" text NOT NULL,
                    ""ProductName"" text NOT NULL,
                    ""ProductType"" text NOT NULL,
                    ""ProductDescription"" text NOT NULL,
                    ""Price"" numeric,
                    ""PhoneNumber"" text,
                    ""Email"" text,
                    ""Latitude"" double precision,
                    ""Longitude"" double precision,
                    ""Rating"" double precision DEFAULT 4.8,
                    ""IsActive"" boolean NOT NULL DEFAULT true,
                    ""CreatedAt"" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
                );

                CREATE TABLE IF NOT EXISTS ""VendorNotifications"" (
                    ""Id"" serial PRIMARY KEY,
                    ""VendorId"" integer NOT NULL,
                    ""OrderId"" integer,
                    ""Title"" text NOT NULL,
                    ""Message"" text NOT NULL,
                    ""NotificationType"" text DEFAULT 'NewOrder',
                    ""CustomerDestination"" text,
                    ""TransitDistanceKm"" double precision,
                    ""IsRead"" boolean NOT NULL DEFAULT false,
                    ""CreatedAt"" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
                );
            ");
        }
        catch
        {
            // Column / table addition fallback
        }

        // Seed initial verified Lagos vendors if none exist
        if (!await db.Vendors.AnyAsync())
        {
            db.Vendors.AddRange(
                new PrimeHomes.API.Models.Vendor
                {
                    VendorName = "Chidi Okafor",
                    StoreName = "Surulere Gadget & Phone Hub",
                    Address = "56 Adeniran Ogunsanya St, Surulere, Lagos",
                    ProductName = "iPhone 15 Pro Max 256GB Titanium",
                    ProductType = "Phone",
                    ProductDescription = "Brand new factory sealed iPhone 15 Pro Max with international warranty and express delivery across Lagos.",
                    Price = 1850000.00m,
                    PhoneNumber = "+234 802 345 6789",
                    Email = "chidi@suruleregadgets.ng",
                    Latitude = 6.4969,
                    Longitude = 3.3578,
                    Rating = 4.9,
                    ExactMatchRate = 99.2,
                    TotalFulfilledOrders = 128,
                    VerifiedMatchOrders = 127,
                    MismatchReportsCount = 1,
                    ImageUrl = "https://images.unsplash.com/photo-1695048133142-1a20484d2569?auto=format&fit=crop&w=800&q=80",
                    SpecificationsJson = "{\"Category\":\"Phone\",\"Brand/Line\":\"iPhone\",\"Storage\":\"256GB\",\"Color/Finish\":\"Titanium\",\"Condition\":\"Brand New / Factory Sealed\"}",
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                },
                new PrimeHomes.API.Models.Vendor
                {
                    VendorName = "Babatunde Alabi",
                    StoreName = "Computer Village Tech Masters",
                    Address = "18 Otigba Street, Computer Village, Ikeja, Lagos",
                    ProductName = "Samsung Galaxy S24 Ultra 512GB",
                    ProductType = "Phone",
                    ProductDescription = "Authentic 512GB Samsung Galaxy S24 Ultra with AI translation features, stylus, and store receipt.",
                    Price = 1750000.00m,
                    PhoneNumber = "+234 803 112 2334",
                    Email = "babatunde@cvtechmasters.ng",
                    Latitude = 6.5937,
                    Longitude = 3.3421,
                    Rating = 4.8,
                    ExactMatchRate = 98.5,
                    TotalFulfilledOrders = 94,
                    VerifiedMatchOrders = 93,
                    MismatchReportsCount = 1,
                    ImageUrl = "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=800&q=80",
                    SpecificationsJson = "{\"Category\":\"Phone\",\"Brand/Line\":\"Samsung\",\"Storage\":\"512GB\",\"Condition\":\"Authentic Original\"}",
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                },
                new PrimeHomes.API.Models.Vendor
                {
                    VendorName = "Amina Yusuf",
                    StoreName = "Lekki Smart Living & Automation",
                    Address = "Plot 12 Admiralty Way, Lekki Phase 1, Lagos",
                    ProductName = "Smart Biometric Security Door Lock X1",
                    ProductType = "Smart Tech",
                    ProductDescription = "Heavy-duty biometric fingerprint, keypad, and NFC card smart security door lock with mobile app unlock.",
                    Price = 185000.00m,
                    PhoneNumber = "+234 814 555 7890",
                    Email = "amina@lekkismarthome.ng",
                    Latitude = 6.4474,
                    Longitude = 3.4723,
                    Rating = 4.9,
                    ExactMatchRate = 100.0,
                    TotalFulfilledOrders = 64,
                    VerifiedMatchOrders = 64,
                    MismatchReportsCount = 0,
                    ImageUrl = "https://images.unsplash.com/photo-1558002038-1055907df827?auto=format&fit=crop&w=800&q=80",
                    SpecificationsJson = "{\"Category\":\"Smart Tech\",\"Condition\":\"Brand New / Factory Sealed\"}",
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                },
                new PrimeHomes.API.Models.Vendor
                {
                    VendorName = "Iya Basirat Adeyemi",
                    StoreName = "Mama Put Bukka & Kitchen",
                    Address = "24 Bode Thomas Street, Surulere, Lagos",
                    ProductName = "Custom Nigerian Meal Bowl (Rice, Yam, Beans, Spaghetti, Beef, Chicken, Liver, Egg)",
                    ProductType = "Food & Dining",
                    ProductDescription = "Freshly cooked rice, yam, beans, spaghetti, beef, chicken, liver, egg, plantain, and stew prepared to exact portion pricing.",
                    Price = 1200.00m,
                    PhoneNumber = "+234 805 444 9090",
                    Email = "orders@mamaputkitchen.ng",
                    Latitude = 6.4945,
                    Longitude = 3.3562,
                    Rating = 4.9,
                    ExactMatchRate = 99.4,
                    TotalFulfilledOrders = 310,
                    VerifiedMatchOrders = 308,
                    MismatchReportsCount = 2,
                    ImageUrl = "https://images.unsplash.com/photo-1604329760661-e71dc83f8f26?auto=format&fit=crop&w=800&q=80",
                    SpecificationsJson = "{\"Category\":\"Food & Dining\",\"Menu\":\"Rice, Yam, Beans, Spaghetti, Beef, Chicken, Liver, Egg\"}",
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                }
            );
            await db.SaveChangesAsync();
        }
        else if (!await db.Vendors.AnyAsync(v => v.StoreName == "Mama Put Bukka & Kitchen"))
        {
            db.Vendors.Add(new PrimeHomes.API.Models.Vendor
            {
                VendorName = "Iya Basirat Adeyemi",
                StoreName = "Mama Put Bukka & Kitchen",
                Address = "24 Bode Thomas Street, Surulere, Lagos",
                ProductName = "Custom Nigerian Meal Bowl (Rice, Yam, Beans, Spaghetti, Beef, Chicken, Liver, Egg)",
                ProductType = "Food & Dining",
                ProductDescription = "Freshly cooked rice, yam, beans, spaghetti, beef, chicken, liver, egg, plantain, and stew prepared to exact portion pricing.",
                Price = 1200.00m,
                PhoneNumber = "+234 805 444 9090",
                Email = "orders@mamaputkitchen.ng",
                Latitude = 6.4945,
                Longitude = 3.3562,
                Rating = 4.9,
                ExactMatchRate = 99.4,
                TotalFulfilledOrders = 310,
                VerifiedMatchOrders = 308,
                MismatchReportsCount = 2,
                ImageUrl = "https://images.unsplash.com/photo-1604329760661-e71dc83f8f26?auto=format&fit=crop&w=800&q=80",
                SpecificationsJson = "{\"Category\":\"Food & Dining\",\"Menu\":\"Rice, Yam, Beans, Spaghetti, Beef, Chicken, Liver, Egg\"}",
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            });
            await db.SaveChangesAsync();
        }

        // Backfill missing product images for any pre-existing vendors
        var vendorsMissingImages = await db.Vendors
            .Where(v => v.ImageUrl == null || v.ImageUrl == "")
            .ToListAsync();
        if (vendorsMissingImages.Count > 0)
        {
            foreach (var v in vendorsMissingImages)
            {
                v.ImageUrl = PrimeHomes.API.Models.Vendor.ResolveDefaultImageUrl(v.ProductName, v.ProductType);
            }
            await db.SaveChangesAsync();
        }
        
        // Seed initial demo user only in Development (or when SEED_DEMO_USER=true)
        var seedDemoUser = app.Environment.IsDevelopment() ||
            string.Equals(Environment.GetEnvironmentVariable("SEED_DEMO_USER"), "true", StringComparison.OrdinalIgnoreCase);

        if (seedDemoUser && !await db.Users.AnyAsync(u => u.Username == "demo"))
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

app.UseForwardedHeaders(new ForwardedHeadersOptions
{
    ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto
});

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
else
{
    app.UseExceptionHandler(errorApp =>
    {
        errorApp.Run(async context =>
        {
            context.Response.StatusCode = StatusCodes.Status500InternalServerError;
            context.Response.ContentType = "application/json";
            await context.Response.WriteAsJsonAsync(new { message = "An unexpected server error occurred." });
        });
    });
}

app.Use(async (context, next) =>
{
    context.Response.Headers.TryAdd("X-Content-Type-Options", "nosniff");
    context.Response.Headers.TryAdd("X-Frame-Options", "DENY");
    context.Response.Headers.TryAdd("Referrer-Policy", "strict-origin-when-cross-origin");
    await next();
});

app.UseCors(corsPolicy);

app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", async (AppDbContext db) =>
{
    var dbHealthy = await db.Database.CanConnectAsync();
    if (!dbHealthy)
    {
        return Results.Json(new { status = "unhealthy", app = "SendAI" }, statusCode: StatusCodes.Status503ServiceUnavailable);
    }

    return Results.Ok(new
    {
        status = "healthy",
        app = "SendAI",
        environment = app.Environment.EnvironmentName,
        timestampUtc = DateTime.UtcNow
    });
});

app.MapControllers();

app.Run();