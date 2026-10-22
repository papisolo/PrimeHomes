namespace PrimeHomes.API.Models;

public class ChatResponse
{
    public string Message { get; set; } = string.Empty;
    public Order? PlacedOrder { get; set; }
    public List<Product>? SuggestedProducts { get; set; }
    public string? ActionType { get; set; } // "order_placed", "recommendations", "general"
}