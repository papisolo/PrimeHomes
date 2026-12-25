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

