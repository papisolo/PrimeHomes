namespace PrimeHomes.API.Models;

public class WebProductResult
{
    public string Title { get; set; } = string.Empty;
    public string Url { get; set; } = string.Empty;
    public string Source { get; set; } = string.Empty; // e.g. "Amazon", "Best Buy", "Home Depot", "Wayfair", "Walmart"
    public string Snippet { get; set; } = string.Empty;
    public string? Price { get; set; }
    public string? StoreLocation { get; set; } // Physical address of the branch or store
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public double? DistanceKm { get; set; } // Distance from user's address
    public string? Rating { get; set; }
    public string? Category { get; set; }
}
