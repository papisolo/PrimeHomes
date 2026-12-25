using Microsoft.EntityFrameworkCore;
using PrimeHomes.API.Models;

namespace PrimeHomes.API.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();
    public DbSet<Vendor> Vendors => Set<Vendor>();
    public DbSet<VendorNotification> VendorNotifications => Set<VendorNotification>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // User constraints
        modelBuilder.Entity<User>(entity =>
        {
            entity.HasIndex(u => u.Username).IsUnique();
            entity.HasIndex(u => u.Email).IsUnique();
        });

        // Order relationships
        modelBuilder.Entity<Order>()
            .HasOne(o => o.User)
            .WithMany(u => u.Orders)
            .HasForeignKey(o => o.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<OrderItem>()
            .HasOne(oi => oi.Order)
            .WithMany(o => o.Items)
            .HasForeignKey(oi => oi.OrderId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<OrderItem>()
            .HasOne(oi => oi.Product)
            .WithMany()
            .HasForeignKey(oi => oi.ProductId)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<OrderItem>()
            .HasOne(oi => oi.Vendor)
            .WithMany()
            .HasForeignKey(oi => oi.VendorId)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<ChatMessage>()
            .HasOne(cm => cm.User)
            .WithMany(u => u.ChatMessages)
            .HasForeignKey(cm => cm.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        // Seed initial products across diverse categories
        modelBuilder.Entity<Product>().HasData(
            new Product
            {
                Id = 1,
                Name = "Skyline Luxury Penthouse (Reservation)",
                Description = "A breathtaking 3-bedroom smart penthouse with panoramic skyline view, private elevator, and complete IoT automation.",
                Category = "Properties",
                Price = 1250000.00m,
                ImageUrl = "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=800&q=80",
                InStock = true,
                Tags = "luxury,penthouse,property,smart-home",
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Product
            {
                Id = 2,
                Name = "Emerald Valley Modern Villa (Reservation)",
                Description = "Modern 4-bedroom eco-architectural villa featuring solar glass roofing, infinity pool, and lush garden terraces.",
                Category = "Properties",
                Price = 890000.00m,
                ImageUrl = "https://images.unsplash.com/photo-1613977257363-707ba9348227?auto=format&fit=crop&w=800&q=80",
                InStock = true,
                Tags = "villa,luxury,garden,pool",
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Product
            {
                Id = 3,
                Name = "Apex Smart Home Hub 4K",
                Description = "Central AI automated controller for lighting, HVAC, biometric security, audio, and energy management.",
                Category = "Smart Tech",
                Price = 499.00m,
                ImageUrl = "https://images.unsplash.com/photo-1558002038-1055907df827?auto=format&fit=crop&w=800&q=80",
                InStock = true,
                Tags = "smart-hub,security,automation,tech",
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Product
            {
                Id = 4,
                Name = "Aura 360° AI Security Surveillance Kit",
                Description = "Four ultra-high-definition night vision cameras with facial recognition, motion alerts, and cloud backup.",
                Category = "Smart Tech",
                Price = 749.00m,
                ImageUrl = "https://images.unsplash.com/photo-1557597774-9d273605dfa9?auto=format&fit=crop&w=800&q=80",
                InStock = true,
                Tags = "security,camera,ai,tech",
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Product
            {
                Id = 5,
                Name = "Nordic Velvet Sculptural Lounge Chair",
                Description = "Ergonomic designer armchair upholstered in stain-resistant velvet with matte brass geometric frame.",
                Category = "Furniture",
                Price = 850.00m,
                ImageUrl = "https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?auto=format&fit=crop&w=800&q=80",
                InStock = true,
                Tags = "furniture,chair,interior,nordic",
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Product
            {
                Id = 6,
                Name = "Minimalist Italian Carrara Marble Dining Table",
                Description = "Hand-finished 8-seater dining table sculpted from Italian Carrara marble with solid oak fluted base.",
                Category = "Furniture",
                Price = 2400.00m,
                ImageUrl = "https://images.unsplash.com/photo-1617806118233-18e1de247200?auto=format&fit=crop&w=800&q=80",
                InStock = true,
                Tags = "dining,table,marble,italian",
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Product
            {
                Id = 7,
                Name = "Complete Architectural & Interior Design Consultation",
                Description = "Comprehensive 3D space planning, bespoke interior rendering, and full project management package.",
                Category = "Services",
                Price = 1200.00m,
                ImageUrl = "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80",
                InStock = true,
                Tags = "service,consultation,interior,architecture",
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Product
            {
                Id = 8,
                Name = "Turnkey Smart Automation Setup & Installation",
                Description = "Professional on-site white-glove setup of all smart lighting, thermostat, locks, and network optimization.",
                Category = "Services",
                Price = 650.00m,
                ImageUrl = "https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80",
                InStock = true,
                Tags = "service,installation,smarthome",
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Product
            {
                Id = 9,
                Name = "PureAir Medical-Grade Whole-Home Air Purifier",
                Description = "HEPA H14 filtration system eliminating 99.99% of airborne particles, allergens, and odors in spaces up to 2500 sq ft.",
                Category = "Smart Tech",
                Price = 520.00m,
                ImageUrl = "https://images.unsplash.com/photo-1585771724684-38269d6639fd?auto=format&fit=crop&w=800&q=80",
                InStock = true,
                Tags = "air-purifier,wellness,tech",
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Product
            {
                Id = 10,
                Name = "SolarEdge Eco-Power Residential Energy Pack",
                Description = "High-output residential solar battery backup system with automatic grid switching and companion mobile analytics.",
                Category = "Smart Tech",
                Price = 3800.00m,
                ImageUrl = "https://images.unsplash.com/photo-1509391365360-2e959784a276?auto=format&fit=crop&w=800&q=80",
                InStock = true,
                Tags = "solar,energy,battery,eco",
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            }
        );

        // Seed initial verified Lagos vendors
        modelBuilder.Entity<Vendor>().HasData(
            new Vendor
            {
                Id = 1,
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
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Vendor
            {
                Id = 2,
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
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Vendor
            {
                Id = 3,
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
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Vendor
            {
                Id = 4,
                VendorName = "Emeka Davies",
                StoreName = "Victoria Island Luxury Interiors",
                Address = "Adeola Odeku Street, Victoria Island, Lagos",
                ProductName = "Italian Top-Grain Leather Executive Recliner",
                ProductType = "Furniture",
                ProductDescription = "Handcrafted Italian leather recliner armchair with ergonomic lumbar support and solid walnut frame.",
                Price = 680000.00m,
                PhoneNumber = "+234 809 777 8899",
                Email = "emeka@viluxuryinteriors.ng",
                Latitude = 6.4281,
                Longitude = 3.4219,
                Rating = 4.7,
                ExactMatchRate = 97.5,
                TotalFulfilledOrders = 40,
                VerifiedMatchOrders = 39,
                MismatchReportsCount = 1,
                ImageUrl = "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=800&q=80",
                SpecificationsJson = "{\"Category\":\"Furniture\",\"Brand/Line\":\"Italian\",\"Color/Finish\":\"Walnut\"}",
                IsActive = true,
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            },
            new Vendor
            {
                Id = 5,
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
                CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
            }
        );
    }
}
