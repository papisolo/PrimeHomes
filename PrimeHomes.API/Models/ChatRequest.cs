namespace PrimeHomes.API.Models;

public class ChatRequest
{
    public string Message { get; set; } = string.Empty;
    public string? DeliveryAddress { get; set; }
    public string? PickupAddress { get; set; } // The store or merchant address to order from
    public string? ContactPhone { get; set; }
    public string? Notes { get; set; }
    public bool ConfirmOrder { get; set; } = false; // Explicit user confirmation to lock specs & place order
    public Dictionary<string, string>? ConfirmedSpecifications { get; set; }
    public int? SelectedVendorId { get; set; }
}