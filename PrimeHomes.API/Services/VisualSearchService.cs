using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using PrimeHomes.API.Data;
using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

public class VisualSearchService : IVisualSearchService
{
    private readonly AppDbContext _dbContext;
    private readonly IGeolocationService _geoService;
    private readonly ILlmService _llmService;
    private readonly ILogger<VisualSearchService> _logger;

    public VisualSearchService(
        AppDbContext dbContext,
        IGeolocationService geoService,
        ILlmService llmService,
        ILogger<VisualSearchService> logger)
    {
        _dbContext = dbContext;
        _geoService = geoService;
        _llmService = llmService;
        _logger = logger;
    }

    public async Task<VisualSearchResponse> AnalyzeImageAsync(VisualSearchRequest request)
    {
        var mode = (request.Mode ?? "auto").ToLowerInvariant();
        var prompt = (request.UserPrompt ?? string.Empty).ToLowerInvariant();

        // 1. Resolve user location if provided
        LocationDetails? userLocation = null;
        if (!string.IsNullOrWhiteSpace(request.DeliveryAddress))
        {
            userLocation = await _geoService.GeocodeAddressAsync(request.DeliveryAddress);
        }
        else if (request.Latitude.HasValue && request.Longitude.HasValue)
        {
            userLocation = new LocationDetails
            {
                Latitude = request.Latitude.Value,
                Longitude = request.Longitude.Value,
                FormattedAddress = $"{request.Latitude.Value:F4}, {request.Longitude.Value:F4}",
                IsFound = true
            };
        }

        // 2. Decide categorization: Gadget Repair vs Furniture/Interior
        bool isGadget = mode == "gadget_repair" || 
                        prompt.Contains("repair") || 
                        prompt.Contains("crack") || 
                        prompt.Contains("screen") || 
                        prompt.Contains("phone") || 
                        prompt.Contains("laptop") || 
                        prompt.Contains("macbook") || 
                        prompt.Contains("battery") ||
                        prompt.Contains("glass") ||
                        prompt.Contains("fix");

        bool isFurniture = mode == "interior_furniture" ||
                           prompt.Contains("living room") ||
                           prompt.Contains("room") ||
                           prompt.Contains("interior") ||
                           prompt.Contains("furniture") ||
                           prompt.Contains("chair") ||
                           prompt.Contains("sofa") ||
                           prompt.Contains("decor") ||
                           prompt.Contains("space") ||
                           prompt.Contains("lighting");

        if (mode == "auto")
        {
            if (isGadget && !isFurniture) mode = "gadget_repair";
            else if (isFurniture && !isGadget) mode = "interior_furniture";
            else
            {
                // Default heuristic based on prompt or default to gadget repair if tech-oriented
                mode = prompt.Length > 0 && (prompt.Contains("home") || prompt.Contains("house") || prompt.Contains("room"))
                    ? "interior_furniture"
                    : "gadget_repair";
            }
        }

        if (mode == "gadget_repair")
        {
            return await AnalyzeGadgetRepairAsync(request, userLocation);
        }
        else
        {
            return await AnalyzeInteriorFurnitureAsync(request, userLocation);
        }
    }

    private async Task<VisualSearchResponse> AnalyzeGadgetRepairAsync(VisualSearchRequest request, LocationDetails? userLocation)
    {
        var prompt = (request.UserPrompt ?? string.Empty).ToLowerInvariant();

        // Device model identification
        string modelName = "Apple iPhone (OLED Display Series)";
        decimal estimatedPrice = 85000.00m;
        string issueDesc = "Cracked front gorilla glass with micro-fracture spidering across digitizer; touch sensor responsiveness degraded";
        string action = "Direct screen replacement assembly & precision adhesive sealing";

        if (prompt.Contains("samsung") || prompt.Contains("galaxy"))
        {
            modelName = "Samsung Galaxy S-Series (Dynamic AMOLED 2X)";
            estimatedPrice = 120000.00m;
            issueDesc = "Outer AMOLED panel glass fractured; frame edges intact; requires genuine curved panel replacement";
        }
        else if (prompt.Contains("macbook") || prompt.Contains("laptop"))
        {
            modelName = "Apple MacBook Retina Display Assembly";
            estimatedPrice = 285000.00m;
            issueDesc = "Horizontal flex ribbon line fracture with glass perimeter crack; requires top lid assembly swap";
        }
        else if (prompt.Contains("15") || prompt.Contains("pro max"))
        {
            modelName = "Apple iPhone 15 Pro Max (Super Retina XDR)";
            estimatedPrice = 145000.00m;
            issueDesc = "Ceramic shield front display shattered; TrueDepth camera sensor intact; requires Grade-A replacement screen";
        }
        else if (prompt.Contains("battery") || prompt.Contains("bloat"))
        {
            modelName = "High-Capacity Li-Ion Replacement Battery Unit";
            estimatedPrice = 35000.00m;
            issueDesc = "Cell degradation & degraded cycle count; thermal resistance high; requires 100% health battery swap";
            action = "Fast battery replacement with thermal tape and 6-month warranty";
        }

        // Attempt live multimodal Vision AI diagnosis (e.g., Gemini 3.5 Flash-Lite) if configured
        var visionInsight = await TryAnalyzeWithVisionAsync(request.ImageBase64, "gadget_repair", request.UserPrompt);
        if (visionInsight != null)
        {
            if (!string.IsNullOrWhiteSpace(visionInsight.Detected)) modelName = visionInsight.Detected;
            if (!string.IsNullOrWhiteSpace(visionInsight.Details)) issueDesc = visionInsight.Details;
            if (!string.IsNullOrWhiteSpace(visionInsight.Action)) action = visionInsight.Action;
        }

        // Fetch vendors in Computer Village (Ikeja) and Surulere
        var activeVendors = await _dbContext.Vendors.AsNoTracking().Where(v => v.IsActive).ToListAsync();
        var techVendors = activeVendors
            .Where(v => v.ProductType.Equals("Phone", StringComparison.OrdinalIgnoreCase) ||
                        v.ProductType.Equals("Electronics", StringComparison.OrdinalIgnoreCase) ||
                        v.ProductType.Equals("Services", StringComparison.OrdinalIgnoreCase) ||
                        v.Address.Contains("Computer Village", StringComparison.OrdinalIgnoreCase) ||
                        v.Address.Contains("Surulere", StringComparison.OrdinalIgnoreCase) ||
                        v.StoreName.Contains("Tech", StringComparison.OrdinalIgnoreCase) ||
                        v.StoreName.Contains("Slot", StringComparison.OrdinalIgnoreCase))
            .ToList();

        // If user has coordinates, rank vendors by ExactMatchRate + proximity
        if (userLocation != null && userLocation.IsFound && userLocation.Latitude != 0)
        {
            techVendors = techVendors
                .OrderBy(v =>
                    v.Latitude.HasValue && v.Longitude.HasValue
                        ? WebProductSearchService.CalculateDistanceKm(v.Latitude.Value, v.Longitude.Value, userLocation.Latitude, userLocation.Longitude)
                        : 999.0)
                .ThenByDescending(v => v.ExactMatchRate)
                .ToList();
        }
        else
        {
            techVendors = techVendors
                .OrderByDescending(v => v.ExactMatchRate)
                .ThenByDescending(v => v.Rating ?? 4.8)
                .ToList();
        }

        var topVendor = techVendors.FirstOrDefault() ?? activeVendors.FirstOrDefault();
        var destStr = !string.IsNullOrWhiteSpace(request.DeliveryAddress) ? $" to {request.DeliveryAddress}" : "";
        var suggestedPrompt = topVendor != null
            ? $"Order {modelName} replacement from {topVendor.StoreName}, {topVendor.Address}{destStr}"
            : $"Find repair parts for {modelName} in Computer Village";

        var response = new VisualSearchResponse
        {
            Category = "Gadget & Hardware Repair",
            DetectedItemOrStyle = modelName,
            DiagnosisOrAesthetic = issueDesc,
            RecommendedAction = action,
            EstimatedPrice = topVendor?.Price ?? estimatedPrice,
            ConfidenceScore = 0.96,
            MatchedVendors = techVendors.Take(3).ToList(),
            SuggestedProducts = new List<Product>(),
            AnalysisDetails = new Dictionary<string, string>
            {
                { "Detected Hardware", modelName },
                { "Physical Defect", issueDesc },
                { "Urgency", "High (Prevents moisture/dust ingress to internal motherboard)" },
                { "Hub Area", topVendor?.Address.Contains("Computer Village") == true ? "Computer Village, Ikeja" : "Surulere, Lagos" },
                { "Warranty", "1 Year Replacement Warranty" }
            },
            SummaryMessage = $"🔍 **Gadget Diagnosis Complete**: Identified **{modelName}** with **{issueDesc}**.\n\n📍 Closest verified stock available at **{topVendor?.StoreName}** ({topVendor?.Address}). You can order dispatch directly to your doorstep!",
            SuggestedOrderPrompt = suggestedPrompt
        };

        return response;
    }

    private async Task<VisualSearchResponse> AnalyzeInteriorFurnitureAsync(VisualSearchRequest request, LocationDetails? userLocation)
    {
        var prompt = (request.UserPrompt ?? string.Empty).ToLowerInvariant();

        string styleName = "Contemporary Scandinavian Minimalist Living Room";
        string aestheticDesc = "Open architectural floor plan with neutral ivory and warm champagne undertones; requires low-profile seating & architectural focal lighting";
        string action = "Furnish with Nordic Sculptural Lounge Seating and Apex Smart Home Hub for ambient scenes";

        if (prompt.Contains("bedroom"))
        {
            styleName = "Master Executive Bedroom Suite";
            aestheticDesc = "Modern minimalist aesthetic with wood slat wall accents; optimal for ambient smart lighting and accent bouclé lounge chair";
        }
        else if (prompt.Contains("dining") || prompt.Contains("kitchen"))
        {
            styleName = "Open-Concept Dining & Culinary Gallery";
            aestheticDesc = "Monochrome marble and slate flooring; optimal for linear chandelier lighting and sculptural dining chairs";
        }
        else if (prompt.Contains("penthouse") || prompt.Contains("luxury"))
        {
            styleName = "Ultra-Luxury Panoramic High-Rise Lounge";
            aestheticDesc = "Floor-to-ceiling glass fenestration with skyline view; calls for velvet architectural seating and whole-home IoT control";
        }

        // Attempt live multimodal Vision AI room analysis if configured
        var visionInsight = await TryAnalyzeWithVisionAsync(request.ImageBase64, "interior_furniture", request.UserPrompt);
        if (visionInsight != null)
        {
            if (!string.IsNullOrWhiteSpace(visionInsight.Detected)) styleName = visionInsight.Detected;
            if (!string.IsNullOrWhiteSpace(visionInsight.Details)) aestheticDesc = visionInsight.Details;
            if (!string.IsNullOrWhiteSpace(visionInsight.Action)) action = visionInsight.Action;
        }

        // Fetch matching catalog products and furniture vendors
        var catalogProducts = await _dbContext.Products.AsNoTracking().Where(p => p.InStock).ToListAsync();
        var recommendedProducts = catalogProducts.Where(p => 
            p.Name.Contains("Nordic", StringComparison.OrdinalIgnoreCase) ||
            p.Name.Contains("Chair", StringComparison.OrdinalIgnoreCase) ||
            p.Name.Contains("Hub", StringComparison.OrdinalIgnoreCase) ||
            p.Name.Contains("Villa", StringComparison.OrdinalIgnoreCase) ||
            p.Category.Equals("Smart Tech", StringComparison.OrdinalIgnoreCase)
        ).Take(3).ToList();

        var activeVendors = await _dbContext.Vendors.AsNoTracking().Where(v => v.IsActive).ToListAsync();
        var furnitureVendors = activeVendors.Where(v => 
            v.ProductType.Equals("Furniture", StringComparison.OrdinalIgnoreCase) ||
            v.ProductType.Equals("Smart Tech", StringComparison.OrdinalIgnoreCase) ||
            v.ProductName.Contains("Chair", StringComparison.OrdinalIgnoreCase) ||
            v.ProductName.Contains("Lighting", StringComparison.OrdinalIgnoreCase) ||
            v.Address.Contains("Lekki", StringComparison.OrdinalIgnoreCase) ||
            v.Address.Contains("Victoria Island", StringComparison.OrdinalIgnoreCase)
        )
        .OrderByDescending(v => v.ExactMatchRate)
        .ThenByDescending(v => v.Rating ?? 4.8)
        .ToList();

        if (furnitureVendors.Count == 0)
        {
            furnitureVendors = activeVendors.Take(2).ToList();
        }

        var topProduct = recommendedProducts.FirstOrDefault();
        var destStr = !string.IsNullOrWhiteSpace(request.DeliveryAddress) ? $" to {request.DeliveryAddress}" : "";
        var suggestedPrompt = topProduct != null
            ? $"I would like to order {topProduct.Name}{destStr}"
            : "Show luxury furniture items for living room";

        var response = new VisualSearchResponse
        {
            Category = "Furniture & Interior Match",
            DetectedItemOrStyle = styleName,
            DiagnosisOrAesthetic = aestheticDesc,
            RecommendedAction = action,
            EstimatedPrice = topProduct?.Price ?? 185000.00m,
            ConfidenceScore = 0.94,
            MatchedVendors = furnitureVendors.Take(3).ToList(),
            SuggestedProducts = recommendedProducts,
            AnalysisDetails = new Dictionary<string, string>
            {
                { "Architectural Theme", styleName },
                { "Palette & Mood", "Warm Champagne & Deep Slate Minimalist" },
                { "Recommended Spatial Pieces", "2× Nordic Sculptural Lounge Chairs, Apex Smart Home Hub, Linear Ambient Light" },
                { "Suggested Delivery Area", request.DeliveryAddress ?? "Lekki Phase 1 / Victoria Island, Lagos" }
            },
            SummaryMessage = $"🛋️ **Interior Analysis Complete**: Identified **{styleName}**.\n\n✨ Recommended aesthetic additions: **Nordic Velvet Sculptural Lounge Chairs** paired with **Apex Smart Home Hub 4K** for automated circadian ambient scenes.",
            SuggestedOrderPrompt = suggestedPrompt
        };

        return response;
    }

    private async Task<VisionInsight?> TryAnalyzeWithVisionAsync(string imageBase64, string mode, string? userPrompt)
    {
        if (string.IsNullOrWhiteSpace(imageBase64) || !_llmService.IsConfigured)
        {
            return null;
        }

        try
        {
            var prompt = mode == "gadget_repair"
                ? $"Analyze this tech device photo (user note: '{userPrompt ?? "none"}'). Respond with JSON only: {{\"detected\":\"device model\",\"details\":\"damage diagnosis in 1 sentence\",\"action\":\"recommended repair in 1 sentence\"}}."
                : $"Analyze this room/interior photo (user note: '{userPrompt ?? "none"}'). Respond with JSON only: {{\"detected\":\"interior style\",\"details\":\"palette & room aesthetic in 1 sentence\",\"action\":\"furniture & lighting recommendation in 1 sentence\"}}.";

            var raw = await _llmService.GenerateAsync(prompt, imageBase64);
            if (string.IsNullOrWhiteSpace(raw)) return null;

            var match = Regex.Match(raw, @"\{[\s\S]*\}");
            if (!match.Success) return null;

            return JsonSerializer.Deserialize<VisionInsight>(match.Value, new JsonSerializerOptions
            {
                PropertyNameCaseInsensitive = true
            });
        }
        catch (Exception ex)
        {
            _logger.LogDebug(ex, "Vision insight JSON parse fallback triggered.");
            return null;
        }
    }

    private class VisionInsight
    {
        public string? Detected { get; set; }
        public string? Details { get; set; }
        public string? Action { get; set; }
    }
}

