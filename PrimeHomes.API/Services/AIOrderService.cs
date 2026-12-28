using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using PrimeHomes.API.Data;
using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

public class AIOrderService : IAIOrderService
{
    private readonly ILlmService _llmService;
    private readonly AppDbContext _dbContext;
    private readonly IGeolocationService _geolocationService;
    private readonly IWebProductSearchService _webProductSearchService;
    private readonly IOrderVerificationService _verificationService;
    private readonly IOrderAlertService _orderAlertService;
    private readonly ILogger<AIOrderService> _logger;

    public AIOrderService(
        ILlmService llmService,
        AppDbContext dbContext,
        IGeolocationService geolocationService,
        IWebProductSearchService webProductSearchService,
        IOrderVerificationService verificationService,
        IOrderAlertService orderAlertService,
        ILogger<AIOrderService> logger)
    {
        _llmService = llmService;
        _dbContext = dbContext;
        _geolocationService = geolocationService;
        _webProductSearchService = webProductSearchService;
        _verificationService = verificationService;
        _orderAlertService = orderAlertService;
        _logger = logger;
    }

    public async Task<ChatResponse> ProcessChatAsync(
        int? userId,
        string message,
        string? deliveryAddress = null,
        string? pickupAddress = null,
        string? contactPhone = null,
        string? notes = null,
        bool confirmOrder = false,
        int? selectedVendorId = null,
        Dictionary<string, string>? confirmedSpecifications = null)
    {
        var products = await _dbContext.Products.AsNoTracking().ToListAsync();

        // 1. Detect Pickup / Merchant Address / Vendor Name (where user wants to order FROM)
        LocationDetails? pickupLocation = null;
        if (string.IsNullOrWhiteSpace(pickupAddress))
        {
            pickupAddress = ExtractPickupAddressFromMessage(message);
        }
        var rawPickupQuery = pickupAddress;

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

        // 3b. Search Registered Platform Vendors for matching items, store names, or types
        var allVendors = await _dbContext.Vendors.AsNoTracking().Where(v => v.IsActive).ToListAsync();
        var (matchedVendors, hasExactVendorMatch, normalizedVendorQuery, namedVendorMatchCount) = SearchVendorsWithMatchInfo(
            message, productSearchQuery, rawPickupQuery ?? pickupAddress, allVendors);

        // If a vendor matches and pickup is not an unrelated explicit external merchant address, link vendor store address & coordinates
        if (matchedVendors.Count > 0)
        {
            var topVendor = matchedVendors.First();
            bool explicitExternalPickup = !string.IsNullOrWhiteSpace(rawPickupQuery) &&
                !MatchesNamedVendor(topVendor, message.ToLowerInvariant(), rawPickupQuery.ToLowerInvariant()) &&
                !topVendor.Address.Contains(rawPickupQuery, StringComparison.OrdinalIgnoreCase);

            var pickupMatchCandidate = rawPickupQuery ?? pickupAddress;
            bool pickupNeedsResolution = !explicitExternalPickup && (
                string.IsNullOrWhiteSpace(pickupMatchCandidate) ||
                (pickupLocation == null || !pickupLocation.IsFound) ||
                (!string.IsNullOrWhiteSpace(pickupMatchCandidate) && (
                    pickupMatchCandidate.Contains(topVendor.StoreName, StringComparison.OrdinalIgnoreCase) || 
                    topVendor.StoreName.Contains(pickupMatchCandidate, StringComparison.OrdinalIgnoreCase) ||
                    pickupMatchCandidate.Contains(topVendor.VendorName, StringComparison.OrdinalIgnoreCase) ||
                    topVendor.VendorName.Contains(pickupMatchCandidate, StringComparison.OrdinalIgnoreCase)
                )));

            if (pickupNeedsResolution && topVendor.Latitude.HasValue && topVendor.Longitude.HasValue)
            {
                pickupAddress = $"{topVendor.StoreName}, {topVendor.Address}";
                pickupLocation = new LocationDetails
                {
                    Query = pickupAddress,
                    FormattedAddress = topVendor.Address,
                    Latitude = topVendor.Latitude.Value,
                    Longitude = topVendor.Longitude.Value,
                    IsFound = true,
                    Type = "pickup"
                };
            }
            else if (pickupNeedsResolution)
            {
                pickupAddress = $"{topVendor.StoreName}, {topVendor.Address}";
            }
        }

        // Recalculate route distance if vendor pickup or delivery location was updated
        if (routeDistanceKm == null && pickupLocation != null && pickupLocation.IsFound && deliveryLocation != null && deliveryLocation.IsFound)
        {
            routeDistanceKm = WebProductSearchService.CalculateDistanceKm(
                pickupLocation.Latitude, pickupLocation.Longitude,
                deliveryLocation.Latitude, deliveryLocation.Longitude);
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

        // 5. Build System & Context Prompt for LLM
        var catalogContext = new StringBuilder();
        catalogContext.AppendLine("Available SendAI Catalog:");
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

        if (matchedVendors.Count > 0)
        {
            if (namedVendorMatchCount > 0)
            {
                liveContext.AppendLine($"\nREQUESTED VENDOR FIRST ({namedVendorMatchCount}), FOLLOWED BY SIMILAR PRODUCTS FROM OTHER VENDORS:");
            }
            else
            {
                liveContext.AppendLine(hasExactVendorMatch
                    ? $"\nREGISTERED PLATFORM VENDORS WITH THIS ITEM ({matchedVendors.Count} verified stores in Lagos):"
                    : $"\nRELATED REGISTERED PLATFORM VENDORS (No exact match for '{normalizedVendorQuery ?? productSearchQuery ?? message}', showing {matchedVendors.Count} closest stores in Lagos):");
            }
            foreach (var v in matchedVendors)
            {
                var priceStr = v.Price.HasValue ? $"NGN {v.Price.Value:N2}" : "Contact Store";
                liveContext.AppendLine($"- Store: \"{v.StoreName}\" (Vendor Owner: {v.VendorName})");
                liveContext.AppendLine($"  Product Available: \"{v.ProductName}\" ({priceStr}) | Type: {v.ProductType}");
                liveContext.AppendLine($"  Store Address: {v.Address}");
                liveContext.AppendLine($"  Description: {v.ProductDescription}");
            }
            if (namedVendorMatchCount > 0 && matchedVendors.Count > namedVendorMatchCount)
            {
                liveContext.AppendLine("INSTRUCTION: Present the requested vendor first, then list the similar product options from the other vendors below it.");
            }
            else if (matchedVendors.Count > 1)
            {
                liveContext.AppendLine("INSTRUCTION: List ALL of these matching vendors clearly in your reply so the customer can compare them and click 'Order from Vendor' on their preferred store. Do NOT pick only one vendor or emit an ```order block when multiple vendors match and the customer has not chosen a specific store.");
            }
            else if (!hasExactVendorMatch)
            {
                liveContext.AppendLine($"INSTRUCTION: Inform the customer clearly that no vendor currently lists the exact requested item ('{normalizedVendorQuery ?? message}'), and present the closest related vendor options above. Do NOT emit an ```order block for a different model.");
            }
        }

        var systemPrompt = $@"You are the SendAI Smart Concierge.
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
4. If the user wants to buy, order, book, reserve, or purchase ANY item (including multi-item food orders):
   - Food & Multi-Item Price Rule: Recognize food keywords (e.g., rice, yam, beans, spaghetti, beef, chicken, liver, egg, fish, turkey, plantain, amala, eba, pounded yam, egusi, stew, moin moin, suya, shawarma, bread, water, drinks) and any attached prices (e.g., 'Order rice 200, beans 500, beef 500 from Mama Put').
   - Keep EVERY item in its own entry inside the `items` array with its exact attached price, and sum all item prices accurately to show the itemized breakdown and total cost in your reply (e.g., 200 + 500 + 500 = NGN 1,200.00).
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

        // 6. Query configured AI Provider (Gemini default / OpenAICompatible / Ollama)
        var aiOutput = await _llmService.GenerateAsync(systemPrompt);

        // Fallback if AI key is unconfigured or endpoint unreachable
        if (string.IsNullOrWhiteSpace(aiOutput))
        {
            aiOutput = GenerateFallbackResponse(message, products, allVendors, matchedVendors, deliveryAddress, pickupAddress, deliveryLocation, pickupLocation, webProducts, routeDistanceKm);
        }

        // 7. Check for Order creation in the response
        Order? createdOrder = null;
        OrderConfirmationPreview? pendingConfirmation = null;
        string cleanResponse = aiOutput;
        string actionType = "general";

        var orderMatch = Regex.Match(aiOutput, @"```order\s*(\{[\s\S]*?\})\s*```", RegexOptions.IgnoreCase);
        OrderActionPayload? parsedAction = null;

        if (orderMatch.Success)
        {
            if (IsOrderingIntent(message) || confirmOrder)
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
            }

            cleanResponse = Regex.Replace(aiOutput, @"```order[\s\S]*?```", "").Trim();
        }

        // Authoritative Food & Multi-Item Priced Parser (guarantees accurate prices & sum even if small LLM miscounts)
        var pricedFoodPayload = TryParsePricedFoodOrder(message, deliveryAddress, pickupAddress, notes);
        if (pricedFoodPayload != null && pricedFoodPayload.Items.Count > 0)
        {
            if (parsedAction == null)
            {
                parsedAction = pricedFoodPayload;
            }
            else
            {
                parsedAction.Items = pricedFoodPayload.Items;
                parsedAction.IsPricedFoodOrder = true;
                if (string.IsNullOrWhiteSpace(parsedAction.PickupAddress)) parsedAction.PickupAddress = pricedFoodPayload.PickupAddress;
                if (string.IsNullOrWhiteSpace(parsedAction.DeliveryAddress)) parsedAction.DeliveryAddress = pricedFoodPayload.DeliveryAddress;
            }
        }
        else if (parsedAction == null && (IsOrderingIntent(message) || confirmOrder))
        {
            parsedAction = DetectOrderFromMessage(message, products, allVendors, deliveryAddress, pickupAddress, notes, selectedVendorId);
        }

        // If multiple platform vendors match the requested item (or only partial/related alternatives exist)
        // and the user has not explicitly selected a store/vendor yet, show ALL matching vendors for selection
        // instead of prematurely locking onto the first vendor — unless the user is ordering a specific catalog product or custom external store.
        bool isPricedFood = parsedAction?.IsPricedFoodOrder == true;
        bool isCatalogProductOrder = products.Any(p => message.Contains(p.Name, StringComparison.OrdinalIgnoreCase));
        bool hasCustomExternalPickup = !string.IsNullOrWhiteSpace(rawPickupQuery) &&
            !HasExplicitStoreInMessage(message, rawPickupQuery, matchedVendors);
        bool hasExplicitStoreSelection =
            confirmOrder ||
            selectedVendorId.HasValue ||
            isPricedFood ||
            HasExplicitStoreInMessage(message, rawPickupQuery, matchedVendors);

        if (matchedVendors.Count > 0 &&
            !isCatalogProductOrder &&
            !hasCustomExternalPickup &&
            !hasExplicitStoreSelection &&
            (matchedVendors.Count > 1 || !hasExactVendorMatch))
        {
            parsedAction = null;
        }

        // 8. Spec-Lock Check: Prevent ambiguous orders from shipping the wrong variant!
        if (parsedAction != null && parsedAction.Items != null && parsedAction.Items.Count > 0)
        {
            var finalPickup = !string.IsNullOrWhiteSpace(parsedAction.PickupAddress) 
                ? parsedAction.PickupAddress 
                : pickupAddress;

            var finalDelivery = !string.IsNullOrWhiteSpace(parsedAction.DeliveryAddress)
                ? parsedAction.DeliveryAddress
                : deliveryAddress;

            var firstRequested = parsedAction.Items.First();
            var selectedVendor = selectedVendorId.HasValue
                ? allVendors.FirstOrDefault(v => v.Id == selectedVendorId.Value)
                : ResolveVendorForItem(firstRequested.Name, finalPickup, allVendors, matchedVendors);

            var matchedCatalog = parsedAction.IsPricedFoodOrder
                ? null
                : products.FirstOrDefault(p =>
                    string.Equals(p.Name, firstRequested.Name, StringComparison.OrdinalIgnoreCase) ||
                    p.Name.Contains(firstRequested.Name, StringComparison.OrdinalIgnoreCase));

            var canonicalName = parsedAction.IsPricedFoodOrder
                ? string.Join(", ", parsedAction.Items.Select(i => i.Name))
                : (selectedVendor?.ProductName ?? matchedCatalog?.Name ?? firstRequested.Name);

            var extractedSpecs = parsedAction.IsPricedFoodOrder
                ? new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
                {
                    ["Category"] = "Food & Dining",
                    ["Items"] = $"{parsedAction.Items.Count} customized portion(s)"
                }
                : _verificationService.ExtractSpecifications(
                    canonicalName,
                    selectedVendor?.ProductDescription ?? matchedCatalog?.Description ?? message,
                    selectedVendor?.ProductType ?? matchedCatalog?.Category);

            // Merge specs mentioned in user's prompt or explicitly confirmed
            var userMentionedSpecs = _verificationService.ExtractSpecifications(message, notes);
            foreach (var kv in userMentionedSpecs)
            {
                extractedSpecs[kv.Key] = kv.Value;
            }
            if (confirmedSpecifications != null)
            {
                foreach (var kv in confirmedSpecifications)
                {
                    if (!string.IsNullOrWhiteSpace(kv.Value))
                    {
                        extractedSpecs[kv.Key] = kv.Value.Trim();
                    }
                }
            }

            var missingClarifications = parsedAction.IsPricedFoodOrder
                ? new List<string>()
                : _verificationService.IdentifyMissingClarifications(
                    canonicalName,
                    selectedVendor?.ProductType ?? matchedCatalog?.Category,
                    extractedSpecs);

            // Check if user only requested a generic category (e.g., "order phone from Surulere") without exact model or explicit confirmation.
            // Priced food orders (e.g., "rice 200, beans 500, beef 500") already specify exact items & prices, so do not block them.
            bool isGenericRequest = !confirmOrder && !parsedAction.IsPricedFoodOrder && (
                (selectedVendor != null && !message.Contains(selectedVendor.ProductName, StringComparison.OrdinalIgnoreCase)) ||
                (matchedCatalog == null && selectedVendor == null && missingClarifications.Count > 0)
            );

            if (isGenericRequest)
            {
                var unitPrice = matchedCatalog?.Price ?? selectedVendor?.Price ?? (firstRequested.Price > 0 ? firstRequested.Price : 185.00m);
                var qty = firstRequested.Quantity > 0 ? firstRequested.Quantity : 1;
                pendingConfirmation = new OrderConfirmationPreview
                {
                    ItemName = canonicalName,
                    Quantity = qty,
                    UnitPrice = unitPrice,
                    TotalAmount = unitPrice * qty,
                    VendorId = selectedVendor?.Id,
                    StoreName = selectedVendor?.StoreName,
                    PickupAddress = selectedVendor?.Address ?? finalPickup,
                    DeliveryAddress = finalDelivery ?? "Default customer address",
                    ExactMatchRate = selectedVendor?.ExactMatchRate ?? 100.0,
                    ReferenceImageUrl = selectedVendor?.ImageUrl ?? matchedCatalog?.ImageUrl,
                    LockedSpecifications = extractedSpecs,
                    MissingClarifications = missingClarifications,
                    ConfirmPrompt = $"Confirm exact order: {canonicalName}" + (selectedVendor != null ? $" from {selectedVendor.StoreName}" : "")
                };

                actionType = "order_confirmation_required";
                cleanResponse = $"🛡️ **Zero-Surprise Spec Check**: Before placing this order, please review and lock the exact specifications for **{canonicalName}**" +
                    (selectedVendor != null ? $" at **{selectedVendor.StoreName}** ({selectedVendor.ExactMatchRate:F0}% Exact-Match Score)" : "") +
                    " so you receive the exact item you expect.";
            }
            else if (userId.HasValue)
            {
                createdOrder = await CreateDatabaseOrderAsync(
                    userId.Value, 
                    parsedAction, 
                    finalDelivery, 
                    finalPickup, 
                    contactPhone, 
                    notes, 
                    products, 
                    allVendors,
                    selectedVendor,
                    extractedSpecs,
                    deliveryLocation, 
                    pickupLocation, 
                    routeDistanceKm);

                actionType = "order_placed";
                
                var routeNote = routeDistanceKm.HasValue ? $" (Transit distance: {routeDistanceKm.Value:F1} km)" : "";
                var fromNote = !string.IsNullOrWhiteSpace(createdOrder.PickupAddress) ? $" from **{createdOrder.PickupAddress}**" : "";
                if (parsedAction.IsPricedFoodOrder)
                {
                    var breakdown = string.Join("\n", createdOrder.Items.Select(i => $"• **{i.ItemName}** (×{i.Quantity}): ₦{i.TotalPrice:N2}"));
                    cleanResponse = $"🍽️ **Food Order Breakdown{fromNote}:**\n{breakdown}\n\n✨ **Order #{createdOrder.OrderNumber}** placed! **Total Cost: ₦{createdOrder.TotalAmount:N2}**{routeNote}.";
                }
                else
                {
                    cleanResponse += $"\n\n✨ **Order #{createdOrder.OrderNumber}** has been recorded with **Locked Specs & AI Proof-of-Pack Protection**{fromNote}! Total: ₦{createdOrder.TotalAmount:N2}{routeNote}.";
                }
            }
            else
            {
                actionType = "auth_required";
                if (parsedAction.IsPricedFoodOrder)
                {
                    var sum = parsedAction.Items.Sum(i => (i.Price > 0 ? i.Price : 0m) * (i.Quantity > 0 ? i.Quantity : 1));
                    var breakdown = string.Join("\n", parsedAction.Items.Select(i => $"• **{i.Name}** (×{(i.Quantity > 0 ? i.Quantity : 1)}): ₦{(i.Price * (i.Quantity > 0 ? i.Quantity : 1)):N2}"));
                    cleanResponse = $"🍽️ **Parsed Food Order Breakdown{(string.IsNullOrWhiteSpace(finalPickup) ? "" : $" from {finalPickup}")}:**\n{breakdown}\n\n💰 **Total Cost: ₦{sum:N2}**";
                }
                cleanResponse += "\n\n💡 Please log in or create an account to finalize and confirm your order!";
            }
        }
        else if (matchedVendors.Count > 0)
        {
            actionType = "vendor_products_found";
            if (namedVendorMatchCount > 0 || (!hasExplicitStoreSelection && (matchedVendors.Count > 1 || !hasExactVendorMatch)))
            {
                var displayQuery = string.IsNullOrWhiteSpace(normalizedVendorQuery) ? message.Trim() : normalizedVendorQuery;
                cleanResponse = BuildVendorListSummary(displayQuery, matchedVendors, hasExactVendorMatch, namedVendorMatchCount);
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
            MatchedVendors = matchedVendors.Count > 0 ? matchedVendors : null,
            PendingOrderConfirmation = pendingConfirmation,
            DistanceKm = routeDistanceKm ?? createdOrder?.DistanceKm,
            ActionType = actionType
        };
    }

    private static readonly string[] FoodKeywords =
    {
        "rice", "jollof", "fried rice", "white rice", "ofada", "coconut rice", "basmati",
        "yam", "pounded yam", "amala", "eba", "garri", "fufu", "semo", "semovita", "wheat", "tuwo",
        "beans", "ewa", "moin moin", "moi moi", "akara",
        "spaghetti", "pasta", "macaroni", "noodles", "indomie",
        "bread", "plantain", "dodo", "potato", "chips", "fries", "asaro", "porridge", "salad", "coleslaw",
        "egusi", "efo", "ewedu", "gbegiri", "ogbono", "okra", "okro", "banga", "oha", "afang", "nsala", "stew", "sauce", "soup", "pepper soup", "ayamase",
        "beef", "chicken", "turkey", "goat meat", "goat", "asun", "suya", "ram", "pork", "meat",
        "liver", "kidney", "shaki", "ponmo", "kpomo", "cowleg", "gizzard",
        "fish", "catfish", "croaker", "titus", "mackerel", "tilapia", "stockfish", "panla", "snail", "prawn", "shrimp",
        "egg", "eggs", "omelette", "shawarma", "burger", "pizza", "meat pie", "chicken pie", "sausage", "puff puff", "cake",
        "water", "zobo", "juice", "coke", "fanta", "sprite", "malt", "malta", "smoothie", "yoghurt", "drink", "food", "meal", "plate", "pack"
    };

    private static string? ExtractPickupAddressFromMessage(string message)
    {
        var trimmed = message.Trim();

        // 1. Matches "from [Vendor/Address] to [Delivery]"
        var fromToMatch = Regex.Match(
            trimmed,
            @"\bfrom\s+(?:this\s+address:?\s*|vendor:?\s*|store:?\s*)?([A-Za-z0-9#\/\-\.,'\s]+?)\s+(?:to deliver|deliver to|to send|send to|to address|to)\s+([A-Za-z0-9#\/\-\.,'\s]+)",
            RegexOptions.IgnoreCase);
        if (fromToMatch.Success)
        {
            var candidate = fromToMatch.Groups[1].Value.Trim().TrimEnd('.', '!', '?', ',');
            if (candidate.Length > 2)
            {
                return candidate;
            }
        }

        // 2. Matches "... from [Vendor/Address]" (supports commas, prices, slashes before "from")
        var trailingFromMatch = Regex.Match(
            trimmed,
            @"\b(?:order|buy|purchase|get|pickup|pick\s*up)?[\s\S]*?\bfrom\s+(?:this\s+address:?\s*|vendor:?\s*|store:?\s*)?([A-Za-z0-9#\/\-\.,'\s]+?)(?=\s+(?:and deliver|and send|please|phone:|notes?:|$))",
            RegexOptions.IgnoreCase);
        if (trailingFromMatch.Success)
        {
            var candidate = trailingFromMatch.Groups[1].Value.Trim().TrimEnd('.', '!', '?', ',');
            if (candidate.Length > 2)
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

        // Fallback: extract general product query from plain item searches or "I want to order <item>"
        var generalQuery = CleanItemSearchPhrase(message, pickupAddress);
        if (!string.IsNullOrWhiteSpace(generalQuery) && generalQuery.Length >= 3)
        {
            return generalQuery;
        }

        return null;
    }

    private static readonly HashSet<string> SearchStopWords = new(StringComparer.OrdinalIgnoreCase)
    {
        "i", "me", "my", "we", "you", "want", "need", "like", "would", "id", "i'd", "can", "could",
        "please", "help", "to", "order", "buy", "purchase", "get", "find", "search", "show", "list",
        "looking", "for", "from", "at", "in", "on", "of", "the", "a", "an", "and", "or", "with",
        "any", "all", "vendors", "vendor", "stores", "store", "sellers", "seller", "shops", "shop",
        "available", "lagos", "nigeria", "deliver", "delivery", "send", "ship", "where", "is", "are",
        "do", "have", "carry", "sell", "selling", "that", "this", "item", "items", "product", "products"
    };

    private static string CleanItemSearchPhrase(string message, string? pickupAddress)
    {
        if (string.IsNullOrWhiteSpace(message)) return string.Empty;

        var working = message.Trim();
        working = Regex.Replace(working, @"\s+\bfrom\s+[\s\S]+$", "", RegexOptions.IgnoreCase).Trim();
        working = Regex.Replace(working, @"\s+\b(?:deliver to|send to|ship to|to address)\s+[\s\S]+$", "", RegexOptions.IgnoreCase).Trim();
        working = Regex.Replace(working, @"\s+\bin\s+(?:lagos|surulere|ikeja|computer village|lekki|victoria island|ikoyi|yaba|alaba|abuja|nigeria)\b[\s\S]*$", "", RegexOptions.IgnoreCase).Trim();
        working = Regex.Replace(working, @"^(?:please\s+)?(?:i\s+would\s+like\s+to|i'?d\s+like\s+to|i\s+want\s+to|can\s+i|could\s+i|where\s+can\s+i\s+(?:get|find|buy)|show\s+me|find\s+(?:me|all)?|search\s+for|looking\s+for)?\s*(?:order|buy|purchase|get)?\b[:\s]*", "", RegexOptions.IgnoreCase).Trim();
        working = Regex.Replace(working, @"^(?:a|an|the|some|any)\s+", "", RegexOptions.IgnoreCase).Trim();

        if (!string.IsNullOrWhiteSpace(pickupAddress))
        {
            working = working.Replace(pickupAddress, "", StringComparison.OrdinalIgnoreCase).Trim();
        }

        return working.Trim(' ', '.', ',', '!', '?', '"', '\'');
    }

    private static List<string> ExtractSearchTokens(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return new List<string>();

        return Regex.Matches(text.ToLowerInvariant(), @"[a-z0-9]+")
            .Select(m => m.Value)
            .Where(t => !SearchStopWords.Contains(t) && (t.Length >= 2 || char.IsDigit(t[0])))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private static bool ContainsWholeToken(string haystack, string token)
    {
        if (string.IsNullOrWhiteSpace(haystack) || string.IsNullOrWhiteSpace(token)) return false;
        // Digits & short tokens require whole word boundaries (so "17" doesn't match "2017");
        // longer alphabetic words allow prefix matching (e.g. "headphone" -> "headphones") without matching inside unrelated words ("phone" -> "headphones").
        var pattern = char.IsDigit(token[0]) || token.Length < 4
            ? $@"\b{Regex.Escape(token)}\b"
            : $@"\b{Regex.Escape(token)}";
        return Regex.IsMatch(haystack, pattern, RegexOptions.IgnoreCase);
    }

    private static bool HasExplicitStoreInMessage(string message, string? pickupQuery, List<Vendor> matchedVendors)
    {
        if (matchedVendors.Count == 0) return false;
        var lowerMsg = message.ToLowerInvariant();
        var lowerPickup = pickupQuery?.ToLowerInvariant() ?? string.Empty;

        return matchedVendors.Any(v =>
            lowerMsg.Contains(v.StoreName.ToLowerInvariant()) ||
            lowerMsg.Contains(v.VendorName.ToLowerInvariant()) ||
            lowerMsg.Contains(v.Address.ToLowerInvariant()) ||
            (!string.IsNullOrWhiteSpace(lowerPickup) && (
                v.StoreName.Contains(lowerPickup, StringComparison.OrdinalIgnoreCase) ||
                lowerPickup.Contains(v.StoreName, StringComparison.OrdinalIgnoreCase) ||
                v.Address.Contains(lowerPickup, StringComparison.OrdinalIgnoreCase))));
    }

    private static string BuildVendorListSummary(string query, List<Vendor> vendors, bool hasExactMatch, int namedVendorCount = 0)
    {
        var sb = new StringBuilder();
        if (namedVendorCount > 0)
        {
            var named = vendors.Take(namedVendorCount).ToList();
            var others = vendors.Skip(namedVendorCount).ToList();

            sb.AppendLine($"🏪 **Requested Vendor**:");
            foreach (var v in named)
            {
                var priceStr = v.Price.HasValue ? $"₦{v.Price.Value:N2}" : "Inquire Store";
                sb.AppendLine($"• **{v.StoreName}** (Vendor: {v.VendorName}) — **{v.ProductName}** ({priceStr})");
                sb.AppendLine($"  📍 {v.Address} • ⭐ {(v.Rating ?? 4.8):F1} • ✓ {v.ExactMatchRate:F0}% Match");
            }

            if (others.Count > 0)
            {
                sb.AppendLine();
                sb.AppendLine($"🔄 **Similar Products from Other Vendors ({others.Count})**:");
                foreach (var v in others)
                {
                    var priceStr = v.Price.HasValue ? $"₦{v.Price.Value:N2}" : "Inquire Store";
                    sb.AppendLine($"• **{v.StoreName}** — **{v.ProductName}** ({priceStr})");
                    sb.AppendLine($"  📍 {v.Address} • ⭐ {(v.Rating ?? 4.8):F1} • ✓ {v.ExactMatchRate:F0}% Match");
                }
            }
        }
        else
        {
            if (hasExactMatch)
            {
                sb.AppendLine($"🏪 Found **{vendors.Count} verified vendor{(vendors.Count == 1 ? "" : "s")}** matching **{query}**:");
            }
            else
            {
                sb.AppendLine($"ℹ️ No registered vendor currently lists an exact match for **{query}**, so here {(vendors.Count == 1 ? "is the closest related vendor" : $"are {vendors.Count} related vendors")} available on SendAI:");
            }
            sb.AppendLine();

            foreach (var v in vendors)
            {
                var priceStr = v.Price.HasValue ? $"₦{v.Price.Value:N2}" : "Inquire Store";
                sb.AppendLine($"• **{v.StoreName}** — **{v.ProductName}** ({priceStr})");
                sb.AppendLine($"  📍 {v.Address} • ⭐ {(v.Rating ?? 4.8):F1} • ✓ {v.ExactMatchRate:F0}% Match");
            }
        }

        sb.AppendLine();
        sb.AppendLine("Tap **Order from Vendor** on any store card below to review quantity, image, and pay directly.");
        return sb.ToString();
    }

    private static bool IsOrderingIntent(string message)
    {
        var lower = message.ToLowerInvariant().Trim();
        return lower.Contains("order") ||
               lower.Contains("buy") ||
               lower.Contains("purchase") ||
               lower.Contains("book now") ||
               lower.Contains("reserve") ||
               lower.Contains("i want to get") ||
               lower.Contains("i'd like to order") ||
               Regex.IsMatch(lower, @"^(?:please\s+)?(?:get|send)(?:\s+me)?\b") ||
               TryParsePricedFoodOrder(message, null, null, null) != null;
    }

    private static bool ContainsFoodKeyword(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return false;
        foreach (var kw in FoodKeywords)
        {
            if (Regex.IsMatch(text, $@"\b{Regex.Escape(kw)}\b", RegexOptions.IgnoreCase))
            {
                return true;
            }
        }
        return false;
    }

    private static OrderActionPayload? TryParsePricedFoodOrder(
        string message,
        string? deliveryAddress,
        string? pickupAddress,
        string? notes)
    {
        if (string.IsNullOrWhiteSpace(message)) return null;

        var working = message.Trim();

        // Remove phone/notes suffixes if appended
        working = Regex.Replace(working, @"\b(?:phone|contact|notes?)\s*:.*$", "", RegexOptions.IgnoreCase).Trim();

        // Capture & remove trailing "deliver/send/ship to ..." and "from ..."
        var extractedPickup = ExtractPickupAddressFromMessage(working);
        var extractedDelivery = ExtractDeliveryAddressFromMessage(working, extractedPickup);

        // Strip "from <vendor/address> [to <delivery>]" from the items clause
        working = Regex.Replace(
            working,
            @"\s+\bfrom\s+[\s\S]+$",
            "",
            RegexOptions.IgnoreCase).Trim();

        working = Regex.Replace(
            working,
            @"\s+\b(?:deliver to|ship to|send to|delivering to|destination:?|to address:?)\s+[\s\S]+$",
            "",
            RegexOptions.IgnoreCase).Trim();

        // Strip any leading emojis/symbols, then strip leading command verbs ("Order", "I want to buy", "Purchase", "Get", etc.)
        working = Regex.Replace(working, @"^[^\p{L}\p{N}]+", "").Trim();
        working = Regex.Replace(
            working,
            @"^(?:please\s+)?(?:i\s+would\s+like\s+to|i'?d\s+like\s+to|i\s+want\s+to|can\s+i|could\s+i|help\s+me)?\s*(?:order|buy|purchase|get|send)(?:\s+me)?\b[:\s]*",
            "",
            RegexOptions.IgnoreCase).Trim();

        if (string.IsNullOrWhiteSpace(working)) return null;

        // Split into comma/semicolon/plus/&/and-separated segments
        var rawSegments = Regex.Split(working, @"\s*(?:,|;|\+|&|\band\b)\s*", RegexOptions.IgnoreCase)
            .Select(s => s.Trim())
            .Where(s => !string.IsNullOrWhiteSpace(s))
            .ToList();

        var parsedItems = new List<OrderItemPayload>();
        int foodMatchedCount = 0;

        foreach (var segment in rawSegments)
        {
            // Match "<qty>x <item> <price>" OR "<item> [for/@/-/=] <currency?><price> [each?]"
            var segMatch = Regex.Match(
                segment,
                @"^(?:(?<qty>\d+)\s*[x×]\s*)?(?<name>[A-Za-z][A-Za-z0-9\/\-\s']*?)(?:\s+(?:for|at|@|-|:|=))?\s*(?:₦|NGN|N|\$)?\s*(?<price>\d{1,3}(?:,\d{3})+|\d+(?:\.\d{1,2})?)\s*(?:naira|ngn)?(?<each>\s+each)?$",
                RegexOptions.IgnoreCase);

            if (!segMatch.Success) continue;

            var rawName = segMatch.Groups["name"].Value.Trim();
            var priceStr = segMatch.Groups["price"].Value.Replace(",", "");
            if (!decimal.TryParse(priceStr, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var price) || price <= 0)
            {
                continue;
            }

            int qty = 1;
            if (segMatch.Groups["qty"].Success && int.TryParse(segMatch.Groups["qty"].Value, out var q) && q > 0)
            {
                qty = q;
            }

            if (ContainsFoodKeyword(rawName))
            {
                foodMatchedCount++;
            }

            // Clean up display name (preserve slash items nicely e.g., "Rice / Yam")
            var formattedName = string.Join(" / ", rawName
                .Split('/', StringSplitOptions.RemoveEmptyEntries)
                .Select(part => System.Globalization.CultureInfo.InvariantCulture.TextInfo.ToTitleCase(part.Trim().ToLowerInvariant())));

            parsedItems.Add(new OrderItemPayload
            {
                Name = formattedName,
                Quantity = qty,
                Price = price,
                HasExplicitPrice = true
            });
        }

        // Trigger when at least one food item has an attached price, OR multiple items have attached prices
        if (parsedItems.Count == 0 || (foodMatchedCount == 0 && parsedItems.Count < 2))
        {
            return null;
        }

        return new OrderActionPayload
        {
            Items = parsedItems,
            IsPricedFoodOrder = true,
            PickupAddress = !string.IsNullOrWhiteSpace(pickupAddress) ? pickupAddress : extractedPickup,
            DeliveryAddress = !string.IsNullOrWhiteSpace(deliveryAddress) ? deliveryAddress : (extractedDelivery ?? "Standard Delivery Address"),
            Notes = notes ?? $"Itemized food order ({parsedItems.Count} item(s))"
        };
    }

    private static readonly HashSet<string> VendorNameGenericTokens = new(StringComparer.OrdinalIgnoreCase)
    {
        "hub", "tech", "masters", "master", "gadget", "gadgets", "phone", "phones", "smart",
        "living", "automation", "audio", "sound", "lab", "kitchen", "bukka", "store", "shop",
        "stores", "luxury", "interiors", "electronics", "services", "lagos", "nigeria"
    };

    private static bool MatchesNamedVendor(Vendor v, string lowerMsg, string lowerPickup)
    {
        var vStore = v.StoreName.ToLowerInvariant();
        var vName = v.VendorName.ToLowerInvariant();

        if (lowerMsg.Contains(vStore) || lowerMsg.Contains(vName))
        {
            return true;
        }

        if (!string.IsNullOrWhiteSpace(lowerPickup) && (
            vStore.Contains(lowerPickup) || lowerPickup.Contains(vStore) ||
            vName.Contains(lowerPickup) || lowerPickup.Contains(vName)))
        {
            return true;
        }

        // Match vendor owner's first/last name (e.g. "Babatunde", "Chidi", "Amina")
        foreach (var namePart in Regex.Matches(vName, @"[a-z]{4,}").Select(m => m.Value))
        {
            if (Regex.IsMatch(lowerMsg, $@"\b{Regex.Escape(namePart)}\b", RegexOptions.IgnoreCase))
            {
                return true;
            }
        }

        // Match distinctive multi-word store name prefix (e.g. "Mama Put", "Computer Village Tech", "Surulere Gadget", "Lekki Audio", "Alaba Tech")
        var storeWords = Regex.Matches(vStore, @"[a-z0-9]+")
            .Select(m => m.Value)
            .ToList();
        if (storeWords.Count >= 2)
        {
            var twoWordPrefix = $"{storeWords[0]} {storeWords[1]}";
            if (Regex.IsMatch(lowerMsg, $@"\b{Regex.Escape(twoWordPrefix)}\b", RegexOptions.IgnoreCase))
            {
                return true;
            }
        }

        // Match a unique brand word in StoreName (e.g. "Alaba" if only Alaba Tech Hub has it)
        var distinctiveStoreTokens = storeWords
            .Where(w => w.Length >= 4 && !VendorNameGenericTokens.Contains(w) &&
                        !new[] { "surulere", "lekki", "ikeja", "victoria", "island", "ikoyi", "yaba" }.Contains(w))
            .ToList();
        if (distinctiveStoreTokens.Any(tok => Regex.IsMatch(lowerMsg, $@"\b{Regex.Escape(tok)}\b", RegexOptions.IgnoreCase)))
        {
            return true;
        }

        return false;
    }

    private static (List<Vendor> Matches, bool HasExactMatch, string NormalizedQuery, int NamedVendorCount) SearchVendorsWithMatchInfo(
        string message,
        string? searchQuery,
        string? pickupAddress,
        List<Vendor> vendors)
    {
        var lowerMsg = message.ToLowerInvariant();
        var cleanQuery = CleanItemSearchPhrase(!string.IsNullOrWhiteSpace(searchQuery) ? searchQuery : message, pickupAddress);
        var lowerQuery = cleanQuery.ToLowerInvariant();
        var lowerPickup = pickupAddress?.ToLowerInvariant() ?? "";
        var queryTokens = ExtractSearchTokens(cleanQuery);
        if (queryTokens.Count == 0)
        {
            queryTokens = ExtractSearchTokens(message);
        }

        // 1. Check if the query explicitly mentions one or more vendors by StoreName or VendorName.
        // When present, return the named vendor(s) FIRST, followed by different vendors offering similar products.
        var namedVendors = vendors
            .Where(v => MatchesNamedVendor(v, lowerMsg, lowerPickup))
            .OrderByDescending(v => lowerMsg.Contains(v.StoreName.ToLowerInvariant()) || lowerMsg.Contains(v.VendorName.ToLowerInvariant()) ? 1 : 0)
            .ThenByDescending(v => v.ExactMatchRate)
            .ThenByDescending(v => v.Rating ?? 4.8)
            .ToList();

        if (namedVendors.Count > 0)
        {
            var namedIds = namedVendors.Select(v => v.Id).ToHashSet();

            // Collect product similarity signals from both the named vendor's catalog item and any product keywords in the query
            var similarityTokens = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var nv in namedVendors)
            {
                foreach (var t in ExtractSearchTokens(nv.ProductName))
                {
                    if (!new[] { "pro", "max", "plus", "mini", "ultra", "lite", "new", "black", "white", "gold", "256gb", "512gb", "1tb", "custom", "meal", "bowl" }.Contains(t))
                    {
                        similarityTokens.Add(t);
                    }
                }
            }
            foreach (var qt in queryTokens)
            {
                bool isOnlyNamedVendorToken = namedVendors.Any(nv =>
                    nv.StoreName.Contains(qt, StringComparison.OrdinalIgnoreCase) ||
                    nv.VendorName.Contains(qt, StringComparison.OrdinalIgnoreCase));
                if (!isOnlyNamedVendorToken)
                {
                    similarityTokens.Add(qt);
                }
            }

            var similarVendors = new List<(Vendor Vendor, int Score)>();
            foreach (var candidate in vendors)
            {
                if (namedIds.Contains(candidate.Id)) continue;

                int simScore = 0;
                var cProd = candidate.ProductName.ToLowerInvariant();
                var cType = candidate.ProductType.ToLowerInvariant();
                var cDesc = candidate.ProductDescription.ToLowerInvariant();
                var cCombined = $"{cProd} {cType} {cDesc}";

                // Same product category/type as the named vendor (e.g. both "Phone", "Electronics", "Smart Tech")
                if (namedVendors.Any(nv => !string.IsNullOrWhiteSpace(nv.ProductType) &&
                    string.Equals(nv.ProductType, candidate.ProductType, StringComparison.OrdinalIgnoreCase)))
                {
                    simScore += 100;
                }

                // Shared product tokens with named vendor product or query item
                foreach (var tok in similarityTokens)
                {
                    if (ContainsWholeToken(cProd, tok))
                    {
                        simScore += 45;
                    }
                    else if (ContainsWholeToken(cCombined, tok))
                    {
                        simScore += 25;
                    }
                }

                if (simScore > 0)
                {
                    similarVendors.Add((candidate, simScore));
                }
            }

            var orderedSimilar = similarVendors
                .OrderByDescending(s => s.Score)
                .ThenByDescending(s => s.Vendor.ExactMatchRate)
                .ThenByDescending(s => s.Vendor.Rating ?? 4.8)
                .Select(s => s.Vendor)
                .ToList();

            var combined = namedVendors
                .Concat(orderedSimilar)
                .DistinctBy(v => v.Id)
                .ToList();

            return (combined, true, cleanQuery, namedVendors.Count);
        }

        var scored = new List<(Vendor Vendor, int Tier, int Score)>();

        foreach (var v in vendors)
        {
            var vStore = v.StoreName.ToLowerInvariant();
            var vName = v.VendorName.ToLowerInvariant();
            var vProd = v.ProductName.ToLowerInvariant();
            var vType = v.ProductType.ToLowerInvariant();
            var vDesc = v.ProductDescription.ToLowerInvariant();
            var vAddr = v.Address.ToLowerInvariant();
            var vCombined = $"{vProd} {vType} {vDesc} {vStore}";

            int score = 0;
            bool isExactOrAllTokenMatch = false;

            // Direct exact phrase / substring match on product name
            if (!string.IsNullOrWhiteSpace(lowerQuery) && lowerQuery.Length >= 3 &&
                (vProd.Contains(lowerQuery) || lowerQuery.Contains(vProd)))
            {
                score += 300;
                isExactOrAllTokenMatch = true;
            }
            else if (lowerMsg.Contains(vStore) || lowerMsg.Contains(vProd))
            {
                score += 250;
                isExactOrAllTokenMatch = true;
            }

            // Explicit pickup / store / area match
            bool matchesPickupStoreOrName = !string.IsNullOrWhiteSpace(lowerPickup) && (
                vStore.Contains(lowerPickup) || lowerPickup.Contains(vStore) ||
                vName.Contains(lowerPickup) || lowerPickup.Contains(vName));
            bool matchesPickupAddress = !string.IsNullOrWhiteSpace(lowerPickup) && (
                vAddr.Contains(lowerPickup) || lowerPickup.Contains(vAddr));

            if (matchesPickupStoreOrName)
            {
                score += 200;
                isExactOrAllTokenMatch = true;
            }
            else if (matchesPickupAddress && queryTokens.Count == 0)
            {
                score += 180;
                isExactOrAllTokenMatch = true;
            }
            else if (matchesPickupAddress)
            {
                // Location bonus when paired with a product token match
                score += 40;
            }

            // Token-by-token scoring across all query words & model numbers
            int matchedTokenCount = 0;
            if (queryTokens.Count > 0)
            {
                int prodTokenCount = 0;

                foreach (var token in queryTokens)
                {
                    bool inProd = ContainsWholeToken(vProd, token);
                    bool inOther = ContainsWholeToken(vCombined, token);

                    if (inProd)
                    {
                        matchedTokenCount++;
                        prodTokenCount++;
                        score += char.IsDigit(token[0]) ? 45 : 35;
                    }
                    else if (inOther)
                    {
                        matchedTokenCount++;
                        score += 20;
                    }
                }

                // All meaningful tokens matched this vendor (e.g. "iphone", "17", "pro", "max")
                if (matchedTokenCount == queryTokens.Count)
                {
                    isExactOrAllTokenMatch = true;
                    score += 150 + (prodTokenCount * 10);
                }
                else if (matchedTokenCount > 0)
                {
                    // Partial/related brand or category match (avoid matching solely on generic filler like "pro"/"max" without brand/product match)
                    bool hasAnchorMatch = queryTokens.Any(t =>
                        !new[] { "pro", "max", "plus", "mini", "ultra", "lite", "new", "black", "white", "gold" }.Contains(t) &&
                        ContainsWholeToken(vCombined, t));

                    if (hasAnchorMatch)
                    {
                        score += matchedTokenCount * 20;
                    }
                    else if (!isExactOrAllTokenMatch)
                    {
                        score = 0;
                    }
                }
                else if (!matchesPickupStoreOrName)
                {
                    // Do not match solely on area address when the user asked for a specific item that does not match
                    score = 0;
                }
            }

            // Category / food keyword fallback if nothing scored yet
            if (score == 0)
            {
                if (!string.IsNullOrWhiteSpace(vType) && ContainsWholeToken(lowerMsg, vType))
                {
                    score += 60;
                    isExactOrAllTokenMatch = true;
                }
                else
                {
                    foreach (var kw in FoodKeywords)
                    {
                        if (ContainsWholeToken(lowerMsg, kw) && (vProd.Contains(kw) || vDesc.Contains(kw) || vStore.Contains(kw)))
                        {
                            score += 50;
                            break;
                        }
                    }
                }
            }

            if (score > 0)
            {
                scored.Add((v, isExactOrAllTokenMatch ? 2 : 1, score));
            }
        }

        if (scored.Count == 0)
        {
            return (new List<Vendor>(), false, cleanQuery, 0);
        }

        bool hasExact = scored.Any(s => s.Tier == 2);
        var targetTier = hasExact ? 2 : 1;

        var results = scored
            .Where(s => s.Tier == targetTier)
            .OrderByDescending(s => s.Score)
            .ThenByDescending(s => s.Vendor.ExactMatchRate)
            .ThenByDescending(s => s.Vendor.Rating ?? 4.8)
            .Select(s => s.Vendor)
            .DistinctBy(v => v.Id)
            .ToList();

        return (results, hasExact, cleanQuery, 0);
    }

    private static Vendor? ResolveVendorForItem(
        string itemName,
        string? pickupAddress,
        List<Vendor> allVendors,
        List<Vendor> matchedVendors)
    {
        var candidatePool = matchedVendors.Count > 0 ? matchedVendors : allVendors;
        return candidatePool.FirstOrDefault(v =>
            string.Equals(v.ProductName, itemName, StringComparison.OrdinalIgnoreCase) ||
            v.ProductName.Contains(itemName, StringComparison.OrdinalIgnoreCase) ||
            itemName.Contains(v.ProductName, StringComparison.OrdinalIgnoreCase) ||
            (!string.IsNullOrWhiteSpace(pickupAddress) &&
             (v.Address.Contains(pickupAddress, StringComparison.OrdinalIgnoreCase) ||
              pickupAddress.Contains(v.StoreName, StringComparison.OrdinalIgnoreCase))));
    }

    private OrderActionPayload DetectOrderFromMessage(
        string message, 
        List<Product> products, 
        List<Vendor> vendors,
        string? deliveryAddress, 
        string? pickupAddress, 
        string? notes,
        int? selectedVendorId = null)
    {
        if (selectedVendorId.HasValue)
        {
            var forcedVendor = vendors.FirstOrDefault(v => v.Id == selectedVendorId.Value);
            if (forcedVendor != null)
            {
                return new OrderActionPayload
                {
                    Items = new List<OrderItemPayload>
                    {
                        new()
                        {
                            Name = forcedVendor.ProductName,
                            Quantity = 1,
                            Price = forcedVendor.Price ?? 185.00m
                        }
                    },
                    DeliveryAddress = deliveryAddress ?? "SendAI Default Address",
                    PickupAddress = !string.IsNullOrWhiteSpace(pickupAddress) ? pickupAddress : forcedVendor.Address,
                    Notes = notes ?? $"Procured directly from vendor {forcedVendor.StoreName} ({forcedVendor.Address})"
                };
            }
        }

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
                DeliveryAddress = deliveryAddress ?? "SendAI Default Address",
                PickupAddress = pickupAddress,
                Notes = notes ?? "AI requested catalog order"
            };
        }

        // Match against registered vendor inventory
        var matchedVendor = vendors.FirstOrDefault(v =>
            lower.Contains(v.ProductName.ToLowerInvariant()) ||
            lower.Contains(v.StoreName.ToLowerInvariant()) ||
            (!string.IsNullOrWhiteSpace(v.ProductType) && lower.Contains(v.ProductType.ToLowerInvariant())));

        if (matchedVendor != null)
        {
            return new OrderActionPayload
            {
                Items = new List<OrderItemPayload>
                {
                    new() 
                    { 
                        Name = matchedVendor.ProductName, 
                        Quantity = 1, 
                        Price = matchedVendor.Price ?? 185.00m 
                    }
                },
                DeliveryAddress = deliveryAddress ?? "SendAI Default Address",
                PickupAddress = !string.IsNullOrWhiteSpace(pickupAddress) ? pickupAddress : matchedVendor.Address,
                Notes = notes ?? $"Procured directly from vendor {matchedVendor.StoreName} ({matchedVendor.Address})"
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
        List<Vendor> allVendors,
        Vendor? preResolvedVendor,
        Dictionary<string, string>? lockedSpecs,
        LocationDetails? deliveryLocation,
        LocationDetails? pickupLocation,
        double? distanceKm)
    {
        var orderNumber = $"PH-{Random.Shared.Next(100000, 999999)}";
        decimal total = 0;

        var orderItems = new List<OrderItem>();
        string? resolvedPickup = pickupLocation != null && pickupLocation.IsFound
            ? pickupLocation.FormattedAddress
            : (!string.IsNullOrWhiteSpace(payload.PickupAddress) ? payload.PickupAddress : pickupAddress);

        foreach (var item in payload.Items)
        {
            var catalogItem = (payload.IsPricedFoodOrder || item.HasExplicitPrice)
                ? null
                : products.FirstOrDefault(p =>
                    string.Equals(p.Name, item.Name, StringComparison.OrdinalIgnoreCase) ||
                    p.Name.Contains(item.Name, StringComparison.OrdinalIgnoreCase));

            var vendorItem = preResolvedVendor ?? allVendors.FirstOrDefault(v =>
                string.Equals(v.ProductName, item.Name, StringComparison.OrdinalIgnoreCase) ||
                v.ProductName.Contains(item.Name, StringComparison.OrdinalIgnoreCase) ||
                item.Name.Contains(v.ProductName, StringComparison.OrdinalIgnoreCase));

            // Respect customer's attached price when explicit (e.g. "rice 200, beans 500, beef 500")
            var unitPrice = (item.HasExplicitPrice && item.Price > 0)
                ? item.Price
                : (catalogItem?.Price ?? vendorItem?.Price ?? (item.Price > 0 ? item.Price : 185.00m));

            var quantity = item.Quantity > 0 ? item.Quantity : 1;
            var itemTotal = unitPrice * quantity;
            total += itemTotal;

            var itemName = (payload.IsPricedFoodOrder || item.HasExplicitPrice)
                ? item.Name
                : (catalogItem?.Name ?? vendorItem?.ProductName ?? item.Name);

            var itemSpecs = (payload.IsPricedFoodOrder || item.HasExplicitPrice)
                ? new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
                {
                    ["Category"] = "Food & Dining",
                    ["UnitPrice"] = $"₦{unitPrice:N2}"
                }
                : (lockedSpecs != null && lockedSpecs.Count > 0
                    ? lockedSpecs
                    : _verificationService.ExtractSpecifications(
                        itemName,
                        vendorItem?.ProductDescription ?? catalogItem?.Description,
                        vendorItem?.ProductType ?? catalogItem?.Category));

            orderItems.Add(new OrderItem
            {
                ProductId = catalogItem?.Id,
                VendorId = vendorItem?.Id,
                ItemName = itemName,
                ReferenceImageUrl = vendorItem?.ImageUrl ?? catalogItem?.ImageUrl,
                SpecificationsJson = JsonSerializer.Serialize(itemSpecs),
                UnitPrice = unitPrice,
                Quantity = quantity,
                TotalPrice = itemTotal
            });

            if (vendorItem != null && string.IsNullOrWhiteSpace(resolvedPickup))
            {
                resolvedPickup = vendorItem.Address;
            }
        }

        var resolvedDelivery = deliveryLocation != null && deliveryLocation.IsFound
            ? deliveryLocation.FormattedAddress
            : (!string.IsNullOrWhiteSpace(payload.DeliveryAddress) ? payload.DeliveryAddress : (deliveryAddress ?? "Registered Account Address"));

        var order = new Order
        {
            UserId = userId,
            OrderNumber = orderNumber,
            TotalAmount = total,
            Status = "Confirmed",
            VerificationStatus = "PendingProof",
            EscrowStatus = "Pending",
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

        var notifiedVendors = new List<Vendor>();
        await using var transaction = await _dbContext.Database.BeginTransactionAsync();
        try
        {
            _dbContext.Orders.Add(order);
            await _dbContext.SaveChangesAsync();

            var notifiedVendorIds = new HashSet<int>();
            var allItemsSummary = string.Join(", ", order.Items.Select(i => $"{i.ItemName} (₦{i.TotalPrice:N0})"));
            foreach (var item in order.Items)
            {
                var matchedVendor = (item.VendorId.HasValue
                        ? allVendors.FirstOrDefault(v => v.Id == item.VendorId.Value)
                        : null)
                    ?? allVendors.FirstOrDefault(v =>
                        string.Equals(v.ProductName, item.ItemName, StringComparison.OrdinalIgnoreCase) ||
                        v.ProductName.Contains(item.ItemName, StringComparison.OrdinalIgnoreCase) ||
                        item.ItemName.Contains(v.ProductName, StringComparison.OrdinalIgnoreCase) ||
                        (!string.IsNullOrWhiteSpace(order.PickupAddress) && (v.Address.Contains(order.PickupAddress, StringComparison.OrdinalIgnoreCase) || order.PickupAddress.Contains(v.StoreName, StringComparison.OrdinalIgnoreCase))));

                if (matchedVendor != null && !notifiedVendorIds.Contains(matchedVendor.Id))
                {
                    notifiedVendorIds.Add(matchedVendor.Id);
                    notifiedVendors.Add(matchedVendor);

                    var notif = new VendorNotification
                    {
                        VendorId = matchedVendor.Id,
                        OrderId = order.Id,
                        Title = $"New Order #{order.OrderNumber} Received!",
                        Message = $"Order #{order.OrderNumber} placed for: {allItemsSummary} | Total: ₦{order.TotalAmount:N2}. Specs locked. Upload AI Proof-of-Pack before dispatch! Destination: {order.DeliveryAddress}.",
                        NotificationType = "NewOrder",
                        CustomerDestination = order.DeliveryAddress,
                        TransitDistanceKm = order.DistanceKm,
                        IsRead = false,
                        CreatedAt = DateTime.UtcNow
                    };
                    _dbContext.VendorNotifications.Add(notif);
                }
            }

            if (notifiedVendorIds.Count > 0)
            {
                await _dbContext.SaveChangesAsync();
                _logger.LogInformation("Dispatched {Count} vendor notifications for Order #{OrderNumber}", notifiedVendorIds.Count, order.OrderNumber);
            }

            await transaction.CommitAsync();
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync();
            _logger.LogWarning(ex, "Transaction failed while creating Order #{OrderNumber}", order.OrderNumber);
            throw;
        }

        // Dispatch external Admin & Vendor alerts (Telegram / Webhook / Email / SMS / WhatsApp) outside DB transaction
        try
        {
            await _orderAlertService.NotifyOrderPlacedAsync(order, notifiedVendors);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "External order alerts failed for Order #{OrderNumber}", order.OrderNumber);
        }

        return order;
    }

    private static string GenerateFallbackResponse(
        string message,
        List<Product> products,
        List<Vendor> allVendors,
        List<Vendor> matchedVendors,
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

        // 4. Registered Platform Vendors in Lagos
        if (matchedVendors != null && matchedVendors.Count > 0)
        {
            sb.AppendLine($"🏪 **Registered Platform Vendors Matching Your Request**:");
            sb.AppendLine("I matched your search with verified physical vendor inventory in Lagos:");
            sb.AppendLine();
            foreach (var v in matchedVendors)
            {
                var priceStr = v.Price.HasValue ? $" • 💰 **₦{v.Price.Value:N2}**" : "";
                sb.AppendLine($"- **{v.ProductName}** ({v.ProductType}){priceStr}");
                sb.AppendLine($"  🏬 *Store*: **{v.StoreName}** (Vendor: {v.VendorName})");
                sb.AppendLine($"  📍 *Address*: {v.Address}");
                sb.AppendLine($"  ℹ️ {v.ProductDescription}");
                sb.AppendLine();
            }
            sb.AppendLine("💡 You can ask me to **\"Order from this vendor\"** to dispatch courier delivery directly to your address!");
            sb.AppendLine();
        }

        // 5. Web Product Options with Locations on Map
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

        // 6. Order intent handling
        if (IsOrderingIntent(message))
        {
            var pricedFood = TryParsePricedFoodOrder(message, deliveryAddress, pickupAddress, null);
            if (pricedFood != null && pricedFood.Items.Count > 0)
            {
                var matchedVendor = matchedVendors?.FirstOrDefault();
                var fromAddr = pickupAddress ?? pricedFood.PickupAddress ?? matchedVendor?.Address;
                var totalSum = pricedFood.Items.Sum(i => i.Price * (i.Quantity > 0 ? i.Quantity : 1));
                var itemsJson = JsonSerializer.Serialize(pricedFood.Items.Select(i => new
                {
                    name = i.Name,
                    quantity = i.Quantity > 0 ? i.Quantity : 1,
                    price = i.Price
                }));

                var breakdown = string.Join("\n", pricedFood.Items.Select(i => $"• **{i.Name}** (×{i.Quantity}): ₦{(i.Price * i.Quantity):N2}"));
                sb.AppendLine($@"Excellent! I parsed your food order and summed the item prices:
{breakdown}

💰 **Total Order Cost**: **₦{totalSum:N2}**
{(string.IsNullOrWhiteSpace(fromAddr) ? "" : $"🏪 Ordering From: **{fromAddr}**\n")}📍 Dispatching To: **{deliveryAddress ?? deliveryLocation?.FormattedAddress ?? pricedFood.DeliveryAddress}**

```order
{{
  ""items"": {itemsJson},
  ""pickupAddress"": ""{fromAddr ?? ""}"",
  ""deliveryAddress"": ""{deliveryAddress ?? deliveryLocation?.FormattedAddress ?? pricedFood.DeliveryAddress}""
}}
```");
                return sb.ToString();
            }

            var matchedProduct = products.FirstOrDefault(p => message.Contains(p.Name, StringComparison.OrdinalIgnoreCase));
            var fallbackVendor = matchedVendors?.FirstOrDefault();
            
            var itemName = matchedProduct?.Name ?? fallbackVendor?.ProductName ?? "Requested Procurement Item";
            var itemPrice = matchedProduct?.Price ?? fallbackVendor?.Price ?? 185.00m;
            var fallbackFromAddr = pickupAddress ?? fallbackVendor?.Address;

            sb.AppendLine($@"Excellent! I have prepared your order for **{itemName}** (₦{itemPrice:N2}).
{(string.IsNullOrWhiteSpace(fallbackFromAddr) ? "" : $"Procuring directly from: **{fallbackFromAddr}**.\n")}Dispatching to: **{deliveryAddress ?? deliveryLocation?.FormattedAddress ?? "Default customer address"}**.

```order
{{
  ""items"": [
    {{ ""name"": ""{itemName}"", ""quantity"": 1, ""price"": {itemPrice:F2} }}
  ],
  ""pickupAddress"": ""{fallbackFromAddr ?? ""}"",
  ""deliveryAddress"": ""{deliveryAddress ?? deliveryLocation?.FormattedAddress ?? "Default customer address"}""
}}
```");
            return sb.ToString();
        }

        sb.AppendLine("Welcome to SendAI! You can tell me an item you want to order and I will search registered vendors and the web for options with physical stores in Lagos. You can also specify an address to order from, and we will handle direct procurement and dispatch for you!");
        return sb.ToString();
    }

    private class OrderActionPayload
    {
        public List<OrderItemPayload> Items { get; set; } = new();
        public string? DeliveryAddress { get; set; }
        public string? PickupAddress { get; set; }
        public string? Notes { get; set; }
        public bool IsPricedFoodOrder { get; set; }
    }

    private class OrderItemPayload
    {
        public string Name { get; set; } = string.Empty;
        public int Quantity { get; set; } = 1;
        public decimal Price { get; set; }
        public bool HasExplicitPrice { get; set; }
    }
}
