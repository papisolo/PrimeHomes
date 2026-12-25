namespace PrimeHomes.API.Models;

public class VisualSearchRequest
{
    public string ImageBase64 { get; set; } = string.Empty;
    public string? Mode { get; set; } = "auto"; // "auto" | "interior_furniture" | "gadget_repair"
    public string? UserPrompt { get; set; }
    public string? DeliveryAddress { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
}

public class VisualSearchResponse
{
    public string Category { get; set; } = string.Empty; // "Furniture & Interior Match" or "Gadget & Hardware Repair"
    public string DetectedItemOrStyle { get; set; } = string.Empty;
    public string DiagnosisOrAesthetic { get; set; } = string.Empty;
    public string RecommendedAction { get; set; } = string.Empty;
    public decimal? EstimatedPrice { get; set; }
    public double ConfidenceScore { get; set; } = 0.95;
    public List<Vendor> MatchedVendors { get; set; } = new();
    public List<Product> SuggestedProducts { get; set; } = new();
    public Dictionary<string, string> AnalysisDetails { get; set; } = new();
    public string SummaryMessage { get; set; } = string.Empty;
    public string? SuggestedOrderPrompt { get; set; }
}

