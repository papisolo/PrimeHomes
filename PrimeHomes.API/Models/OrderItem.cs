using System.Text.Json.Serialization;

namespace PrimeHomes.API.Models;

public class OrderItem
{
    public int Id { get; set; }
    public int OrderId { get; set; }

    [JsonIgnore]
    public Order? Order { get; set; }

    public int? ProductId { get; set; }
    public Product? Product { get; set; }

    public int? VendorId { get; set; }
    public Vendor? Vendor { get; set; }

    public string ItemName { get; set; } = string.Empty;
    public string? ReferenceImageUrl { get; set; }
    public string? SpecificationsJson { get; set; }
    public decimal UnitPrice { get; set; }
    public int Quantity { get; set; } = 1;
    public decimal TotalPrice { get; set; }
}
