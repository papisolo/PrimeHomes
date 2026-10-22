using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

public interface IAIOrderService
{
    Task<ChatResponse> ProcessChatAsync(
        int? userId,
        string message,
        string? deliveryAddress = null,
        string? contactPhone = null,
        string? notes = null);
}
