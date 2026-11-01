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
    private readonly IGeolocationService _geolocationService;
    private readonly IWebProductSearchService _webProductSearchService;
    private readonly ILogger<AIOrderService> _logger;

    public AIOrderService(
        IOllamaService ollamaService,
        AppDbContext dbContext,
        IGeolocationService geolocationService,
        IWebProductSearchService webProductSearchService,
        ILogger<AIOrderService> logger)
    {
        _ollamaService = ollamaService;
        _dbContext = dbContext;
        _geolocationService = geolocationService;
        _webProductSearchService = webProductSearchService;
        _logger = logger;
    }

    public async Task<ChatResponse> ProcessChatAsync(
        int? userId,
        string message,
        string? deliveryAddress = null,
        string? pickupAddress = null,
        string? contactPhone = null,
        string? notes = null)
    {
        var products = await _dbContext.Products.AsNoTracking().ToListAsync();

        // 1. Detect Pickup / Merchant Address (where user wants to order FROM)
        LocationDetails? pickupLocation = null;
        if (string.IsNullOrWhiteSpace(pickupAddress))
        {
            pickupAddress = ExtractPickupAddressFromMessage(message);
        }

        if (!string.IsNullOrWhiteSpace(pickupAddress))
        {
            pickupLocation = await _geolocationService.GeocodeAddressAsync(pickupAddress);
            if (pickupLocation != null && pickupLocation.IsFound)
            {
                pickupLocation.Type = "pickup";
                pickupAddress = pickupLocation.FormattedAddress;
            }
        }

        // 2. Detect Delivery Destination Address (where user wants items delivered TO)
        LocationDetails? deliveryLocation = null;
        if (string.IsNullOrWhiteSpace(deliveryAddress))
        {
            deliveryAddress = ExtractDeliveryAddressFromMessage(message, pickupAddress);
        }

        if (!string.IsNullOrWhiteSpace(deliveryAddress))
        {
            deliveryLocation = await _geolocationService.GeocodeAddressAsync(deliveryAddress);
            if (deliveryLocation != null && deliveryLocation.IsFound)
            {
                deliveryLocation.Type = "delivery";
                deliveryAddress = deliveryLocation.FormattedAddress;
            }
        }

        // Calculate distance between pickup and delivery if both known
        double? routeDistanceKm = null;
        if (pickupLocation != null && pickupLocation.IsFound && deliveryLocation != null && deliveryLocation.IsFound)
        {
            routeDistanceKm = WebProductSearchService.CalculateDistanceKm(
                pickupLocation.Latitude, pickupLocation.Longitude,
                deliveryLocation.Latitude, deliveryLocation.Longitude);
        }

        // 3. Web Surfing: Search internet for product options, stores, and alternatives
        List<WebProductResult> webProducts = new();
        var productSearchQuery = ExtractProductSearchQuery(message, products, pickupAddress);
        if (!string.IsNullOrWhiteSpace(productSearchQuery))
        {
            var userLat = deliveryLocation?.Latitude ?? pickupLocation?.Latitude;
            var userLon = deliveryLocation?.Longitude ?? pickupLocation?.Longitude;
            var userCity = deliveryLocation?.City ?? deliveryLocation?.Query ?? deliveryLocation?.FormattedAddress ?? pickupLocation?.City ?? pickupLocation?.Query;

            webProducts = await _webProductSearchService.SearchRelatedProductsAsync(
                productSearchQuery, 4, userLat, userLon, userCity);
        }

        // 4. Gather recent conversation context if user is authenticated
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

        // 5. Build System & Context Prompt for Ollama
        var catalogContext = new StringBuilder();
        catalogContext.AppendLine("Available PrimeHomes Catalog:");
        foreach (var p in products.Take(10))
        {
            catalogContext.AppendLine($"- ID {p.Id}: \"{p.Name}\" (${p.Price:F2}) [{p.Category}] - {p.Description}");
        }

        var liveContext = new StringBuilder();
        if (pickupLocation != null && pickupLocation.IsFound)
        {
            liveContext.AppendLine($"\nVERIFIED STORE / MERCHANT ADDRESS (ORDER FROM):");
            liveContext.AppendLine($"- Address: {pickupLocation.FormattedAddress}");
            liveContext.AppendLine($"- Coordinates: Lat {pickupLocation.Latitude:F4}, Lon {pickupLocation.Longitude:F4}");
            if (!string.IsNullOrWhiteSpace(pickupLocation.City)) liveContext.AppendLine($"- City: {pickupLocation.City}");
        }

        if (deliveryLocation != null && deliveryLocation.IsFound)
        {
            liveContext.AppendLine($"\nVERIFIED DELIVERY DESTINATION (DELIVER TO):");
            liveContext.AppendLine($"- Address: {deliveryLocation.FormattedAddress}");
            liveContext.AppendLine($"- Coordinates: Lat {deliveryLocation.Latitude:F4}, Lon {deliveryLocation.Longitude:F4}");
            if (!string.IsNullOrWhiteSpace(deliveryLocation.City)) liveContext.AppendLine($"- City: {deliveryLocation.City}");
        }

        if (routeDistanceKm.HasValue)
        {
            liveContext.AppendLine($"\nESTIMATED TRANSIT DISTANCE: {routeDistanceKm.Value:F1} km (Express Dispatch Available)");
        }

        if (webProducts.Count > 0)
        {
            liveContext.AppendLine($"\nLIVE PRODUCT OPTIONS ON THE MAP (Different models & physical store branches):");
            foreach (var wp in webProducts)
            {
                liveContext.AppendLine($"- Product: \"{wp.Title}\" | Retailer: {wp.Source} | Price: {wp.Price ?? "Market"} | Store: {wp.StoreLocation}");
                if (wp.DistanceKm.HasValue) liveContext.AppendLine($"  Distance: {wp.DistanceKm.Value:F1} km away");
                liveContext.AppendLine($"  Details: {wp.Snippet}");
            }
        }

        var systemPrompt = $@"You are the PrimeHomes AI Smart Concierge.
You assist customers with recommendations, custom orders, ordering from specific merchant addresses, live internet product options with map locations, and direct procurement.

{catalogContext}
{liveContext}

IMPORTANT RULES:
1. Always be polite, modern, and helpful.
2. If the user provides an address to order FROM (e.g. 'Order from [Address]'):
   - Confirm that you have pinned and verified the merchant/store address on the map.
   - If they also specified an item, confirm you will dispatch a courier to procure and deliver that item directly to their address.
   - If no item was mentioned, confirm the store address on the map and ask what item they would like procured from there.
3. If the user provides an item to search:
   - Describe the options and similar items found.
   - Highlight that their physical store locations are plotted on the interactive map with price tags and distances.
4. If the user wants to buy, order, book, reserve, or purchase ANY item:
   - Confirm enthusiastically in your conversational reply.
   - At the VERY END of your response, output a single JSON block wrapped in ```order:
   ```order
   {{
     ""items"": [
       {{ ""name"": ""Exact Item Name"", ""quantity"": 1, ""price"": 499.00 }}
     ],
     ""pickupAddress"": ""{(string.IsNullOrWhiteSpace(pickupAddress) ? "" : pickupAddress)}"",
     ""deliveryAddress"": ""{(string.IsNullOrWhiteSpace(deliveryAddress) ? "Default customer address" : deliveryAddress)}"",
     ""notes"": ""{(string.IsNullOrWhiteSpace(notes) ? "AI order" : notes)}""
   }}
   ```
5. Do not output the ```order block unless the user is explicitly placing an order or confirming a purchase.

{(historySummary.Length > 0 ? "Recent chat context:\n" + historySummary : "")}
User Message: {message}
Assistant Response:";

        // 6. Query Ollama
        var aiOutput = await _ollamaService.GenerateAsync(systemPrompt);

        // Fallback if Ollama is empty or unreachable
        if (string.IsNullOrWhiteSpace(aiOutput))
        {
            aiOutput = GenerateFallbackResponse(message, products, deliveryAddress, pickupAddress, deliveryLocation, pickupLocation, webProducts, routeDistanceKm);
        }

        // 7. Check for Order creation in the response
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
            parsedAction = DetectOrderFromMessage(message, products, deliveryAddress, pickupAddress, notes);
        }

        // 8. If order detected, save to PostgreSQL
        if (parsedAction != null && parsedAction.Items != null && parsedAction.Items.Count > 0)
        {
            var finalPickup = !string.IsNullOrWhiteSpace(parsedAction.PickupAddress) 
                ? parsedAction.PickupAddress 
                : pickupAddress;

            var finalDelivery = !string.IsNullOrWhiteSpace(parsedAction.DeliveryAddress)
                ? parsedAction.DeliveryAddress
                : deliveryAddress;

            if (userId.HasValue)
            {
                createdOrder = await CreateDatabaseOrderAsync(
                    userId.Value, 
                    parsedAction, 
                    finalDelivery, 
                    finalPickup, 
                    contactPhone, 
                    notes, 
                    products, 
                    deliveryLocation, 
                    pickupLocation, 
                    routeDistanceKm);

                actionType = "order_placed";
                
                var routeNote = routeDistanceKm.HasValue ? $" (Transit distance: {routeDistanceKm.Value:F1} km)" : "";
                var fromNote = !string.IsNullOrWhiteSpace(createdOrder.PickupAddress) ? $" from **{createdOrder.PickupAddress}**" : "";
                cleanResponse += $"\n\n✨ **Order #{createdOrder.OrderNumber}** has been successfully recorded in your account{fromNote}! Total: ${createdOrder.TotalAmount:N2}{routeNote}.";
            }
            else
            {
                actionType = "auth_required";
                cleanResponse += "\n\n💡 Please log in or create an account to finalize and confirm your order!";
            }
        }
        else if (pickupLocation != null && pickupLocation.IsFound && (deliveryLocation == null || !deliveryLocation.IsFound))
        {
            actionType = "pickup_location_fetched";
        }
        else if (webProducts.Count > 0)
        {
            actionType = "web_products_found";
        }
        else if (deliveryLocation != null && deliveryLocation.IsFound)
        {
            actionType = "location_fetched";
        }

        // 9. Persist chat history if authenticated
        if (userId.HasValue)
        {
            _dbContext.ChatMessages.Add(new ChatMessage
            {
                UserId = userId.Value,
                Role = "user",
                Content = message,
                ActionType = "user_prompt",
                CreatedAt = DateTime.UtcNow
            });

            _dbContext.ChatMessages.Add(new ChatMessage
            {
                UserId = userId.Value,
                Role = "assistant",
                Content = cleanResponse,
                ActionType = actionType,
                CreatedAt = DateTime.UtcNow
            });

            await _dbContext.SaveChangesAsync();
        }

        return new ChatResponse
        {
            Message = cleanResponse,
            PlacedOrder = createdOrder,
            SuggestedProducts = products.Take(3).ToList(),
            Location = deliveryLocation,
            PickupLocation = pickupLocation,
            WebProducts = webProducts,
            DistanceKm = routeDistanceKm ?? createdOrder?.DistanceKm,
            ActionType = actionType
        };
    }

    private static string? ExtractPickupAddressFromMessage(string message)
    {
        var trimmed = message.Trim();

        // 1. Matches "order from [Address]", "buy from [Address]", "order ... from [Address]"
        var orderFromMatch = Regex.Match(
            trimmed, 
            @"\b(?:order(?:\s+[a-zA-Z0-9\s]+)?\s+from|buy(?:\s+[a-zA-Z0-9\s]+)?\s+from|purchase(?:\s+[a-zA-Z0-9\s]+)?\s+from|pickup\s+from|get(?:\s+[a-zA-Z0-9\s]+)?\s+from|order from this address:?|from address:?|from:)\s+([A-Za-z0-9#\/\-\.,\s]+?)(?=\s+(?:to deliver|to send|to address|to|and deliver|and send|please|phone|notes|$))", 
            RegexOptions.IgnoreCase);
        if (orderFromMatch.Success)
        {
            var candidate = orderFromMatch.Groups[1].Value.Trim().TrimEnd('.', '!', '?', ',');
            if (candidate.Length > 3)
            {
                return candidate;
            }
        }

        // 2. Matches "from [Address] to [Address]"
        var fromToMatch = Regex.Match(
            trimmed, 
            @"\bfrom\s+([A-Za-z0-9#\/\-\.,\s]+?)\s+(?:to|deliver to|send to)\s+([A-Za-z0-9#\/\-\.,\s]+)", 
            RegexOptions.IgnoreCase);
        if (fromToMatch.Success)
        {
            var candidate = fromToMatch.Groups[1].Value.Trim().TrimEnd('.', '!', '?', ',');
            if (candidate.Length > 3)
            {
                return candidate;
            }
        }

        return null;
    }

    private static string? ExtractDeliveryAddressFromMessage(string message, string? alreadyExtractedPickup)
    {
        var trimmed = message.Trim();

        // 1. Matches "deliver to [Address]", "ship to [Address]", "send to [Address]"
        var deliveryMatch = Regex.Match(
            trimmed, 
            @"\b(?:deliver to|ship to|send to|order to|delivering to|destination:?|to address:?|to:)\s+([A-Za-z0-9#\/\-\.,\s]+?)(?=\s+(?:and|with|please|notes?:|phone:|contact:|$))", 
            RegexOptions.IgnoreCase);
        if (deliveryMatch.Success)
        {
            var candidate = deliveryMatch.Groups[1].Value.Trim().TrimEnd('.', '!', '?', ',');
            if (candidate.Length > 3 && !string.Equals(candidate, alreadyExtractedPickup, StringComparison.OrdinalIgnoreCase))
            {
                return candidate;
            }
        }

        // 2. Matches "from [Pickup] to [Delivery]"
        var fromToMatch = Regex.Match(
            trimmed, 
            @"\bfrom\s+([A-Za-z0-9#\/\-\.,\s]+?)\s+(?:to|deliver to|send to)\s+([A-Za-z0-9#\/\-\.,\s]+)", 
            RegexOptions.IgnoreCase);
        if (fromToMatch.Success)
        {
            var candidate = fromToMatch.Groups[2].Value.Trim().TrimEnd('.', '!', '?', ',');
            if (candidate.Length > 3)
            {
                return candidate;
            }
        }

        // 3. Matches standard street/plot patterns if no pickup was extracted or if different
        var plotMatch = Regex.Match(
            trimmed, 
            @"\b((?:Plot|Block|House|Flat|No\.?|Suite)\s+[0-9A-Za-z#\/\-]+\s+[A-Za-z0-9\s,.-]+(?:Street|St|Avenue|Ave|Road|Rd|Way|Close|Cl|Crescent|Cres|Estate|Phase|GRA|Layout|Lagos|Abuja|Port Harcourt)[A-Za-z0-9\s,.-]*)", 
            RegexOptions.IgnoreCase);
        if (plotMatch.Success)
        {
            var candidate = plotMatch.Groups[1].Value.Trim().TrimEnd('.', '!', '?');
            if (!string.Equals(candidate, alreadyExtractedPickup, StringComparison.OrdinalIgnoreCase))
            {
                return candidate;
            }
        }

        // 4. Prominent Nigerian hubs
        var hubMatch = Regex.Match(
            trimmed,
            @"\b((?:Lekki(?: Phase [0-9])?|Victoria Island|Ikoyi|Ikeja(?: GRA)?|Yaba|Surulere|Garki(?: [0-9])?|Wuse(?: [0-9])?|Maitama|Asokoro|Gwarinpa)(?:,\s*[A-Za-z\s]+)?)",
            RegexOptions.IgnoreCase);
        if (hubMatch.Success)
        {
            var candidate = hubMatch.Groups[1].Value.Trim().TrimEnd('.', '!', '?');
            if (!string.Equals(candidate, alreadyExtractedPickup, StringComparison.OrdinalIgnoreCase))
            {
                return candidate;
            }
        }

        return null;
    }

    private static string? ExtractProductSearchQuery(string message, List<Product> catalog, string? pickupAddress)
    {
        var lower = message.ToLowerInvariant();

        // Check for search intent or product query
        bool isSearchIntent = lower.Contains("where can i get") ||
                              lower.Contains("where can i find") ||
                              lower.Contains("where to buy") ||
                              lower.Contains("surf the internet") ||
                              lower.Contains("search the web") ||
                              lower.Contains("search the internet") ||
                              lower.Contains("find online") ||
                              lower.Contains("find related") ||
                              lower.Contains("related products") ||
                              lower.Contains("options for") ||
                              lower.Contains("similar to") ||
                              lower.Contains("looking for") ||
                              lower.Contains("compare") ||
                              lower.Contains("show me") ||
                              lower.Contains("options of");

        if (isSearchIntent)
        {
            var cleaned = message
                .Replace("where can I get", "", StringComparison.OrdinalIgnoreCase)
                .Replace("where can i find", "", StringComparison.OrdinalIgnoreCase)
                .Replace("where to buy", "", StringComparison.OrdinalIgnoreCase)
                .Replace("surf the internet for", "", StringComparison.OrdinalIgnoreCase)
                .Replace("search the web for", "", StringComparison.OrdinalIgnoreCase)
                .Replace("search the internet for", "", StringComparison.OrdinalIgnoreCase)
                .Replace("find related products to", "", StringComparison.OrdinalIgnoreCase)
                .Replace("find related products for", "", StringComparison.OrdinalIgnoreCase)
                .Replace("related products to", "", StringComparison.OrdinalIgnoreCase)
                .Replace("related products for", "", StringComparison.OrdinalIgnoreCase)
                .Replace("options for", "", StringComparison.OrdinalIgnoreCase)
                .Replace("options of", "", StringComparison.OrdinalIgnoreCase)
                .Replace("show me", "", StringComparison.OrdinalIgnoreCase)
                .Replace("looking for", "", StringComparison.OrdinalIgnoreCase)
                .Replace("i want", "", StringComparison.OrdinalIgnoreCase)
                .Trim(' ', '?', '!', '.', ',', '"', '\'');

            if (!string.IsNullOrWhiteSpace(cleaned) && cleaned.Length > 2)
            {
                return cleaned;
            }
        }

        // If message is "Order [item] from [address]"
        var orderItemFromAddressMatch = Regex.Match(
            message, 
            @"\b(?:order|buy|purchase|get)\s+([A-Za-z0-9\s\-]+?)\s+from\s+", 
            RegexOptions.IgnoreCase);
        if (orderItemFromAddressMatch.Success)
        {
            var candidate = orderItemFromAddressMatch.Groups[1].Value.Trim();
            if (candidate.Length > 2 && !candidate.Equals("items", StringComparison.OrdinalIgnoreCase))
            {
                return candidate;
            }
        }

        // Match known catalog item
        var matchedCatalog = catalog.FirstOrDefault(p => lower.Contains(p.Name.ToLowerInvariant()));
        if (matchedCatalog != null)
        {
            return matchedCatalog.Name;
        }

        return null;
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

    private OrderActionPayload DetectOrderFromMessage(
        string message, 
        List<Product> products, 
        string? deliveryAddress, 
        string? pickupAddress, 
        string? notes)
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
                DeliveryAddress = deliveryAddress ?? "PrimeHomes Default Address",
                PickupAddress = pickupAddress,
                Notes = notes ?? "AI requested catalog order"
            };
        }

        // Clean custom requested item title
        var cleanTitle = message
            .Replace("order", "", StringComparison.OrdinalIgnoreCase)
            .Replace("i want to buy", "", StringComparison.OrdinalIgnoreCase)
            .Replace("please buy", "", StringComparison.OrdinalIgnoreCase)
            .Replace("purchase", "", StringComparison.OrdinalIgnoreCase);

        if (!string.IsNullOrWhiteSpace(pickupAddress))
        {
            cleanTitle = cleanTitle.Replace("from " + pickupAddress, "", StringComparison.OrdinalIgnoreCase)
                                   .Replace("from this address", "", StringComparison.OrdinalIgnoreCase);
        }
        if (!string.IsNullOrWhiteSpace(deliveryAddress))
        {
            cleanTitle = cleanTitle.Replace("to " + deliveryAddress, "", StringComparison.OrdinalIgnoreCase);
        }

        cleanTitle = cleanTitle.Trim(' ', '.', ',', '!', '?');

        return new OrderActionPayload
        {
            Items = new List<OrderItemPayload>
            {
                new() 
                { 
                    Name = string.IsNullOrWhiteSpace(cleanTitle) ? "Custom Requested Item" : cleanTitle, 
                    Quantity = 1, 
                    Price = 185.00m 
                }
            },
            DeliveryAddress = deliveryAddress ?? "Standard Delivery Address",
            PickupAddress = pickupAddress,
            Notes = notes ?? (!string.IsNullOrWhiteSpace(pickupAddress) ? $"Procured from {pickupAddress}" : "Custom AI request")
        };
    }

    private async Task<Order> CreateDatabaseOrderAsync(
        int userId,
        OrderActionPayload payload,
        string? deliveryAddress,
        string? pickupAddress,
        string? phone,
        string? notes,
        List<Product> products,
        LocationDetails? deliveryLocation,
        LocationDetails? pickupLocation,
        double? distanceKm)
    {
        var orderNumber = $"PH-{Random.Shared.Next(100000, 999999)}";
        decimal total = 0;

        var orderItems = new List<OrderItem>();
        foreach (var item in payload.Items)
        {
            var catalogItem = products.FirstOrDefault(p =>
                string.Equals(p.Name, item.Name, StringComparison.OrdinalIgnoreCase) ||
                p.Name.Contains(item.Name, StringComparison.OrdinalIgnoreCase));

            var unitPrice = catalogItem?.Price ?? (item.Price > 0 ? item.Price : 185.00m);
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

        var resolvedDelivery = deliveryLocation != null && deliveryLocation.IsFound
            ? deliveryLocation.FormattedAddress
            : (!string.IsNullOrWhiteSpace(payload.DeliveryAddress) ? payload.DeliveryAddress : (deliveryAddress ?? "Registered Account Address"));

        var resolvedPickup = pickupLocation != null && pickupLocation.IsFound
            ? pickupLocation.FormattedAddress
            : (!string.IsNullOrWhiteSpace(payload.PickupAddress) ? payload.PickupAddress : pickupAddress);

        var order = new Order
        {
            UserId = userId,
            OrderNumber = orderNumber,
            TotalAmount = total,
            Status = "Confirmed",
            DeliveryAddress = resolvedDelivery,
            PickupAddress = resolvedPickup,
            PickupLatitude = pickupLocation?.Latitude,
            PickupLongitude = pickupLocation?.Longitude,
            DeliveryLatitude = deliveryLocation?.Latitude,
            DeliveryLongitude = deliveryLocation?.Longitude,
            DistanceKm = distanceKm,
            ContactPhone = phone ?? string.Empty,
            Notes = !string.IsNullOrWhiteSpace(payload.Notes) ? payload.Notes : (notes ?? "Created via AI Smart Concierge"),
            CreatedAt = DateTime.UtcNow,
            Items = orderItems
        };

        _dbContext.Orders.Add(order);
        await _dbContext.SaveChangesAsync();

        return order;
    }

    private static string GenerateFallbackResponse(
        string message,
        List<Product> products,
        string? deliveryAddress,
        string? pickupAddress,
        LocationDetails? deliveryLocation,
        LocationDetails? pickupLocation,
        List<WebProductResult> webProducts,
        double? distanceKm)
    {
        var sb = new StringBuilder();

        // 1. Acknowledge Store / Pickup Location ordered from
        if (pickupLocation != null && pickupLocation.IsFound)
        {
            sb.AppendLine($"🏪 **Merchant / Store Location Verified**: **{pickupLocation.FormattedAddress}** (Lat: {pickupLocation.Latitude:F4}, Lon: {pickupLocation.Longitude:F4}).");
            sb.AppendLine();
        }

        // 2. Acknowledge Delivery Location
        if (deliveryLocation != null && deliveryLocation.IsFound)
        {
            sb.AppendLine($"📍 **Delivery Destination Confirmed**: **{deliveryLocation.FormattedAddress}** (Lat: {deliveryLocation.Latitude:F4}, Lon: {deliveryLocation.Longitude:F4}).");
            sb.AppendLine();
        }

        // 3. Transit distance
        if (distanceKm.HasValue)
        {
            sb.AppendLine($"🚗 **Estimated Transit Route**: **{distanceKm.Value:F1} km** direct courier dispatch between store and your destination.");
            sb.AppendLine();
        }

        // 4. Web Product Options with Locations on Map
        if (webProducts.Count > 0)
        {
            sb.AppendLine($"🌐 **Live Product Options & Store Locations on the Map**:");
            sb.AppendLine("I queried the internet for options and similar items. Each option's physical store branch is plotted on the map above:");
            sb.AppendLine();
            foreach (var wp in webProducts)
            {
                var distStr = wp.DistanceKm.HasValue ? $" • {wp.DistanceKm.Value:F1} km away" : "";
                sb.AppendLine($"- **{wp.Title}**");
                sb.AppendLine($"  🏬 *Store*: **{wp.Source}** ({wp.StoreLocation ?? "Branch"}){distStr}");
                if (!string.IsNullOrWhiteSpace(wp.Price)) sb.AppendLine($"  💰 *Price*: **{wp.Price}**");
                if (!string.IsNullOrWhiteSpace(wp.Snippet)) sb.AppendLine($"  ℹ️ {wp.Snippet}");
                sb.AppendLine();
            }
            sb.AppendLine("💡 Click **\"Order from this Store\"** on any card or pin on the map to order directly!");
            return sb.ToString();
        }

        // 5. Order intent handling
        if (IsOrderingIntent(message))
        {
            var matched = products.FirstOrDefault(p => message.Contains(p.Name, StringComparison.OrdinalIgnoreCase));
            var itemName = matched?.Name ?? "Requested Procurement Item";
            var itemPrice = matched?.Price ?? 185.00m;

            sb.AppendLine($@"Excellent! I have prepared your order for **{itemName}** (${itemPrice:F2}).
{(string.IsNullOrWhiteSpace(pickupAddress) ? "" : $"Procuring directly from: **{pickupAddress}**.\n")}Dispatching to: **{deliveryAddress ?? deliveryLocation?.FormattedAddress ?? "Default customer address"}**.

```order
{{
  ""items"": [
    {{ ""name"": ""{itemName}"", ""quantity"": 1, ""price"": {itemPrice:F2} }}
  ],
  ""pickupAddress"": ""{pickupAddress ?? ""}"",
  ""deliveryAddress"": ""{deliveryAddress ?? deliveryLocation?.FormattedAddress ?? "Default customer address"}""
}}
```");
            return sb.ToString();
        }

        sb.AppendLine("Welcome to PrimeHomes AI! You can tell me an item you want to order and I will search the web for different options with their physical store locations on the map. You can also specify an address to order from, and we will handle direct procurement and dispatch for you!");
        return sb.ToString();
    }

    private class OrderActionPayload
    {
        public List<OrderItemPayload> Items { get; set; } = new();
        public string? DeliveryAddress { get; set; }
        public string? PickupAddress { get; set; }
        public string? Notes { get; set; }
    }

    private class OrderItemPayload
    {
        public string Name { get; set; } = string.Empty;
        public int Quantity { get; set; } = 1;
        public decimal Price { get; set; }
    }
}
