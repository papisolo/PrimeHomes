namespace PrimeHomes.API.Models;

public class LocationDetails
{
    public string Query { get; set; } = string.Empty;
    public string FormattedAddress { get; set; } = string.Empty;
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public string? City { get; set; }
    public string? State { get; set; }
    public string? Country { get; set; }
    public string? PostalCode { get; set; }
    public string? MapUrl { get; set; }
    public bool IsFound { get; set; }
    public string? Source { get; set; } // e.g. "OpenStreetMap (Nominatim)" or "Google Maps"
    public string? Type { get; set; } // "delivery" or "pickup"
}

