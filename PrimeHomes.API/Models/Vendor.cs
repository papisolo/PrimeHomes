using System.ComponentModel.DataAnnotations;

namespace PrimeHomes.API.Models;

public class Vendor
{
    public int Id { get; set; }

    [Required]
    [MaxLength(150)]
    public string VendorName { get; set; } = string.Empty;

    [Required]
    [MaxLength(200)]
    public string StoreName { get; set; } = string.Empty;

    [Required]
    [MaxLength(300)]
    public string Address { get; set; } = string.Empty;

    [Required]
    [MaxLength(200)]
    public string ProductName { get; set; } = string.Empty;

    [Required]
    [MaxLength(100)]
    public string ProductType { get; set; } = string.Empty; // e.g. Phone, Smart Tech, Furniture, Electronics, Services

    [Required]
    public string ProductDescription { get; set; } = string.Empty;

    public decimal? Price { get; set; }

    [MaxLength(50)]
    public string? PhoneNumber { get; set; }

    [MaxLength(150)]
    public string? Email { get; set; }

    public double? Latitude { get; set; }
    public double? Longitude { get; set; }

    public double? Rating { get; set; } = 4.8;
    public bool IsActive { get; set; } = true;

    // Zero-Surprise Fulfillment & Trust Scoring
    public string? ImageUrl { get; set; }
    public string? SpecificationsJson { get; set; }
    public int TotalFulfilledOrders { get; set; } = 0;
    public int VerifiedMatchOrders { get; set; } = 0;
    public int MismatchReportsCount { get; set; } = 0;
    public double ExactMatchRate { get; set; } = 100.0;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    private static readonly (string[] Keywords, string Url)[] DefaultImageMap =
    {
        (new[] { "iphone", "apple" }, "https://images.unsplash.com/photo-1695048133142-1a20484d2569?auto=format&fit=crop&w=800&q=80"),
        (new[] { "samsung", "galaxy" }, "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=800&q=80"),
        (new[] { "macbook", "laptop" }, "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80"),
        (new[] { "bose", "headphone", "audio", "speaker", "earbud" }, "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80"),
        (new[] { "smart", "lock", "biometric", "camera", "hub" }, "https://images.unsplash.com/photo-1558002038-1055907df827?auto=format&fit=crop&w=800&q=80"),
        (new[] { "furniture", "chair", "sofa", "table", "decor", "nordic" }, "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=800&q=80"),
        (new[] { "food", "dining", "rice", "yam", "beans", "spaghetti", "meal", "bukka", "kitchen" }, "https://images.unsplash.com/photo-1604329760661-e71dc83f8f26?auto=format&fit=crop&w=800&q=80"),
        (new[] { "phone", "screen", "repair", "gadget" }, "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80"),
    };

    /// <summary>
    /// Returns a curated product image URL matched by product name or category keywords.
    /// </summary>
    public static string ResolveDefaultImageUrl(string? productName, string? productType)
    {
        var haystack = $"{productName} {productType}".ToLowerInvariant();
        foreach (var (keywords, url) in DefaultImageMap)
        {
            if (keywords.Any(k => haystack.Contains(k, StringComparison.Ordinal)))
            {
                return url;
            }
        }

        return "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80";
    }
}

public class VendorRegisterDto
{
    [Required(ErrorMessage = "Vendor name is required")]
    public string VendorName { get; set; } = string.Empty;

    [Required(ErrorMessage = "Vendor store name is required")]
    public string StoreName { get; set; } = string.Empty;

    [Required(ErrorMessage = "Vendor address is required")]
    public string Address { get; set; } = string.Empty;

    [Required(ErrorMessage = "Vendor product name is required")]
    public string ProductName { get; set; } = string.Empty;

    [Required(ErrorMessage = "Product type is required")]
    public string ProductType { get; set; } = string.Empty;

    [Required(ErrorMessage = "Product description is required")]
    public string ProductDescription { get; set; } = string.Empty;

    public decimal? Price { get; set; }
    public string? PhoneNumber { get; set; }
    public string? Email { get; set; }
    public string? ImageUrl { get; set; }
    public string? SpecificationsJson { get; set; }
}

