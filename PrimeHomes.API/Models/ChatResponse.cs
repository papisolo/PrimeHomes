namespace PrimeHomes.API.Models;

public class ChatResponse
{
    public string Message { get; set; } = string.Empty;
    public Order? PlacedOrder { get; set; }
    public List<Product>? SuggestedProducts { get; set; }
    public LocationDetails? Location { get; set; } // Delivery destination location
    public LocationDetails? PickupLocation { get; set; } // Store / merchant source location ordered from
    public List<WebProductResult>? WebProducts { get; set; }
    public List<Vendor>? MatchedVendors { get; set; } // Platform registered vendors matching item/order query
    public OrderConfirmationPreview? PendingOrderConfirmation { get; set; } // Spec-lock preview before order is created
    public double? DistanceKm { get; set; }
    public string? ActionType { get; set; } // "order_placed", "order_confirmation_required", "order_from_address", "vendor_products_found", "recommendations", "location_fetched", "web_products_found", "general"
}
