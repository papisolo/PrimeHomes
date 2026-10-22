using System.Text.Json.Serialization;

namespace PrimeHomes.API.Models;

public class Order
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [JsonIgnore]
    public User? User { get; set; }

    public string OrderNumber { get; set; } = string.Empty;
    public decimal TotalAmount { get; set; }
    public string Status { get; set; } = "Confirmed"; // Confirmed, Processing, Shipped, Delivered, Cancelled
    public string DeliveryAddress { get; set; } = "Default Profile Address";
    public string ContactPhone { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public List<OrderItem> Items { get; set; } = new();
}
