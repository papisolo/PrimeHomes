namespace PrimeHomes.API.Models;

public class ChatRequest
{
    public string Message { get; set; } = string.Empty;
    public string? DeliveryAddress { get; set; }
    public string? ContactPhone { get; set; }
    public string? Notes { get; set; }
}