using System.ComponentModel.DataAnnotations;

namespace PrimeHomes.API.Models;

public class VendorNotification
{
    [Key]
    public int Id { get; set; }

    [Required]
    public int VendorId { get; set; }
    public Vendor? Vendor { get; set; }

    public int? OrderId { get; set; }
    public Order? Order { get; set; }

    [Required]
    public string Title { get; set; } = string.Empty;

    [Required]
    public string Message { get; set; } = string.Empty;

    public string NotificationType { get; set; } = "NewOrder"; // "NewOrder" | "RepairInquiry" | "StockAlert"

    public string? CustomerDestination { get; set; }

    public double? TransitDistanceKm { get; set; }

    public bool IsRead { get; set; } = false;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

