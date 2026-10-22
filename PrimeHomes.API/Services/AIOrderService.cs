using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using PrimeHomes.API.Data;
using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

public class AIOrderService : IAIOrderService
{
    private readonly IOllamaService _ollamaService;
    private readonly AppDbContext _dbContext;
    private readonly ILogger<AIOrderService> _logger;

    public AIOrderService(
        IOllamaService ollamaService,
        AppDbContext dbContext,
        ILogger<AIOrderService> logger)
    {
        _ollamaService = ollamaService;
        _dbContext = dbContext;
        _logger = logger;
    }

    public async Task<ChatResponse> ProcessChatAsync(
        int? userId,
        string message,
        string? deliveryAddress = null,
        string? contactPhone = null,
        string? notes = null)
    {
        var products = await _dbContext.Products.AsNoTracking().ToListAsync();

        // 1. Gather recent conversation context if user is authenticated
        var historySummary = new StringBuilder();
        if (userId.HasValue)
        {
            var recentMessages = await _dbContext.ChatMessages
                .Where(m => m.UserId == userId.Value)
                .OrderByDescending(m => m.CreatedAt)
                .Take(6)
                .OrderBy(m => m.CreatedAt)
                .ToListAsync();

            foreach (var msg in recentMessages)
            {
                historySummary.AppendLine($"{msg.Role}: {msg.Content}");
            }
        }

        // 2. Build the System & Context Prompt for Ollama
        var catalogContext = new StringBuilder();
        catalogContext.AppendLine("Available PrimeHomes Catalog:");
        foreach (var p in products.Take(12))
        {
            catalogContext.AppendLine($"- ID {p.Id}: \"{p.Name}\" (${p.Price:F2}) [{p.Category}] - {p.Description}");
        }

        var systemPrompt = $@"You are the PrimeHomes AI Smart Concierge.
You assist customers with recommendations, information, and direct orders for ANYTHING they request (smart home tech, furniture, luxury real estate/villa bookings, maintenance services, or custom items).

{catalogContext}

IMPORTANT RULES:
1. Always be polite, modern, and helpful.
2. If the user asks for recommendations, suggest items from the catalog.
3. If the user wants to buy, order, book, reserve, or purchase ANY item (even if not explicitly in the catalog, treat it as a custom order item with a reasonable estimated price):
   - You MUST confirm the order enthusiastically in your conversational reply.
   - At the VERY END of your response, output a single JSON block wrapped in ```order:
   ```order
   {{
     ""items"": [
       {{ ""name"": ""Exact Item Name"", ""quantity"": 1, ""price"": 499.00 }}
     ],
     ""deliveryAddress"": ""{(string.IsNullOrWhiteSpace(deliveryAddress) ? "User address" : deliveryAddress)}"",
     ""notes"": ""{(string.IsNullOrWhiteSpace(notes) ? "AI order" : notes)}""
   }}
   ```
4. Do not output the ```order block unless the user is explicitly placing an order or confirming a purchase.

{(historySummary.Length > 0 ? "Recent chat context:\n" + historySummary : "")}
User Message: {message}
Assistant Response:";

        // 3. Query Ollama
        var aiOutput = await _ollamaService.GenerateAsync(systemPrompt);

        // Fallback if Ollama is empty or unreachable
        if (string.IsNullOrWhiteSpace(aiOutput))
        {
            aiOutput = GenerateFallbackResponse(message, products, deliveryAddress);
        }

        // 4. Check for Order creation in the response
        Order? createdOrder = null;
        string cleanResponse = aiOutput;
        string actionType = "general";

        var orderMatch = Regex.Match(aiOutput, @"```order\s*(\{[\s\S]*?\})\s*```", RegexOptions.IgnoreCase);
        OrderActionPayload? parsedAction = null;

        if (orderMatch.Success)
        {
            try
            {
                var json = orderMatch.Groups[1].Value;
                parsedAction = JsonSerializer.Deserialize<OrderActionPayload>(json, new JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true
                });
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to parse order JSON block from AI output.");
            }

            cleanResponse = Regex.Replace(aiOutput, @"```order[\s\S]*?```", "").Trim();
        }
        else if (IsOrderingIntent(message))
        {
            // Fallback intent detector if model forgot ```order block
            parsedAction = DetectOrderFromMessage(message, products, deliveryAddress, notes);
        }

        // 5. If order detected and user is authenticated, save order to PostgreSQL
        if (parsedAction != null && parsedAction.Items != null && parsedAction.Items.Count > 0)
        {
            if (userId.HasValue)
            {
                createdOrder = await CreateDatabaseOrderAsync(userId.Value, parsedAction, deliveryAddress, contactPhone, notes, products);
                actionType = "order_placed";
                cleanResponse += $"\n\n✨ Order #{createdOrder.OrderNumber} has been successfully recorded in your account! Total: ${createdOrder.TotalAmount:N2}.";
            }
            else
            {
                actionType = "auth_required";
                cleanResponse += "\n\n💡 Please log in or create an account to finalize and confirm your order!";
            }
        }

        // 6. Find relevant suggestions
        var suggested = products
            .Where(p => message.Contains(p.Name, StringComparison.OrdinalIgnoreCase) ||
                        message.Contains(p.Category, StringComparison.OrdinalIgnoreCase) ||
                        p.Tags.Split(',').Any(t => message.Contains(t.Trim(), StringComparison.OrdinalIgnoreCase)))
            .Take(3)
            .ToList();

        if (suggested.Count == 0 && actionType == "general")
        {
            suggested = products.Take(3).ToList();
        }

        // 7. Persist messages for authenticated user
        if (userId.HasValue)
        {
            _dbContext.ChatMessages.Add(new ChatMessage
            {
                UserId = userId.Value,
                Role = "user",
                Content = message,
                CreatedAt = DateTime.UtcNow
            });

            _dbContext.ChatMessages.Add(new ChatMessage
            {
                UserId = userId.Value,
                Role = "assistant",
                Content = cleanResponse,
                ActionType = actionType,
                ActionPayloadJson = createdOrder != null ? JsonSerializer.Serialize(new { orderId = createdOrder.Id, orderNumber = createdOrder.OrderNumber }) : null,
                CreatedAt = DateTime.UtcNow
            });

            await _dbContext.SaveChangesAsync();
        }

        return new ChatResponse
        {
            Message = cleanResponse,
            PlacedOrder = createdOrder,
            SuggestedProducts = suggested,
            ActionType = actionType
        };
    }

    private static bool IsOrderingIntent(string message)
    {
        var lower = message.ToLowerInvariant();
        return lower.Contains("order") ||
               lower.Contains("buy") ||
               lower.Contains("purchase") ||
               lower.Contains("book now") ||
               lower.Contains("reserve") ||
               lower.Contains("i want to get") ||
               lower.Contains("i'd like to order");
    }

    private OrderActionPayload DetectOrderFromMessage(string message, List<Product> products, string? address, string? notes)
    {
        var lower = message.ToLowerInvariant();
        var matched = products.FirstOrDefault(p => lower.Contains(p.Name.ToLowerInvariant()));

        if (matched != null)
        {
            return new OrderActionPayload
            {
                Items = new List<OrderItemPayload>
                {
                    new() { Name = matched.Name, Quantity = 1, Price = matched.Price }
                },
                DeliveryAddress = address ?? "PrimeHomes Default Address",
                Notes = notes ?? "AI chat requested order"
            };
        }

        // Custom item query (e.g. "order 2 custom marble tables")
        var cleanTitle = message
            .Replace("order", "", StringComparison.OrdinalIgnoreCase)
            .Replace("i want to buy", "", StringComparison.OrdinalIgnoreCase)
            .Replace("please buy", "", StringComparison.OrdinalIgnoreCase)
            .Replace("purchase", "", StringComparison.OrdinalIgnoreCase)
            .Trim();

        return new OrderActionPayload
        {
            Items = new List<OrderItemPayload>
            {
                new() { Name = string.IsNullOrWhiteSpace(cleanTitle) ? "Custom Requested Item" : cleanTitle, Quantity = 1, Price = 150.00m }
            },
            DeliveryAddress = address ?? "Standard Delivery Address",
            Notes = notes ?? "Custom AI request"
        };
    }

    private async Task<Order> CreateDatabaseOrderAsync(
        int userId,
        OrderActionPayload payload,
        string? address,
        string? phone,
        string? notes,
        List<Product> products)
    {
        var orderNumber = $"PH-{Random.Shared.Next(100000, 999999)}";
        decimal total = 0;

        var orderItems = new List<OrderItem>();
        foreach (var item in payload.Items)
        {
            var catalogItem = products.FirstOrDefault(p =>
                string.Equals(p.Name, item.Name, StringComparison.OrdinalIgnoreCase) ||
                p.Name.Contains(item.Name, StringComparison.OrdinalIgnoreCase));

            var unitPrice = catalogItem?.Price ?? (item.Price > 0 ? item.Price : 150.00m);
            var quantity = item.Quantity > 0 ? item.Quantity : 1;
            var itemTotal = unitPrice * quantity;
            total += itemTotal;

            orderItems.Add(new OrderItem
            {
                ProductId = catalogItem?.Id,
                ItemName = catalogItem?.Name ?? item.Name,
                UnitPrice = unitPrice,
                Quantity = quantity,
                TotalPrice = itemTotal
            });
        }

        var order = new Order
        {
            UserId = userId,
            OrderNumber = orderNumber,
            TotalAmount = total,
            Status = "Confirmed",
            DeliveryAddress = !string.IsNullOrWhiteSpace(payload.DeliveryAddress) ? payload.DeliveryAddress : (address ?? "Registered Account Address"),
            ContactPhone = phone ?? string.Empty,
            Notes = !string.IsNullOrWhiteSpace(payload.Notes) ? payload.Notes : (notes ?? "Created via AI Chat Assistant"),
            CreatedAt = DateTime.UtcNow,
            Items = orderItems
        };

        _dbContext.Orders.Add(order);
        await _dbContext.SaveChangesAsync();

        return order;
    }

    private static string GenerateFallbackResponse(string message, List<Product> products, string? address)
    {
        var lower = message.ToLowerInvariant();
        var matched = products.FirstOrDefault(p =>
            lower.Contains(p.Name.ToLowerInvariant()) ||
            lower.Contains(p.Category.ToLowerInvariant()));

        if (matched != null)
        {
            if (IsOrderingIntent(message))
            {
                return $@"Great choice! I have prepared your order for **{matched.Name}** (${matched.Price:F2}).

```order
{{
  ""items"": [
    {{ ""name"": ""{matched.Name}"", ""quantity"": 1, ""price"": {matched.Price:F2} }}
  ],
  ""deliveryAddress"": ""{address ?? "Default delivery address"}""
}}
```";
            }

            return $"I'd recommend the **{matched.Name}** (${matched.Price:F2}) in our {matched.Category} collection! {matched.Description}. Would you like me to place an order for this?";
        }

        if (IsOrderingIntent(message))
        {
            return $@"I'll be glad to help you order that! I've noted your request and processed the order details for you.

```order
{{
  ""items"": [
    {{ ""name"": ""{message.Trim()}"", ""quantity"": 1, ""price"": 150.00 }}
  ],
  ""deliveryAddress"": ""{address ?? "Default delivery address"}""
}}
```";
        }

        return "Welcome to PrimeHomes! I am your AI Smart Assistant. You can ask me to recommend items, search through our catalog of luxury properties, furniture, and smart appliances, or simply tell me to order anything you'd like!";
    }

    private class OrderActionPayload
    {
        public List<OrderItemPayload> Items { get; set; } = new();
        public string? DeliveryAddress { get; set; }
        public string? Notes { get; set; }
    }

    private class OrderItemPayload
    {
        public string Name { get; set; } = string.Empty;
        public int Quantity { get; set; } = 1;
        public decimal Price { get; set; }
    }
}
