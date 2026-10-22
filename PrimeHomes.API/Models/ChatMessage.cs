using System.Text.Json.Serialization;

namespace PrimeHomes.API.Models;

public class ChatMessage
{
    public int Id { get; set; }
    public int? UserId { get; set; }

    [JsonIgnore]
    public User? User { get; set; }

    public string Role { get; set; } = "user"; // "user", "assistant", "system"
    public string Content { get; set; } = string.Empty;
    public string? ActionType { get; set; } // "order_placed", "recommendations", "general"
    public string? ActionPayloadJson { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
