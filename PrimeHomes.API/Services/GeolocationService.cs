using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

public class GeolocationService : IGeolocationService
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly ILogger<GeolocationService> _logger;

    public GeolocationService(
        HttpClient httpClient,
        IConfiguration configuration,
        ILogger<GeolocationService> logger)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _logger = logger;

        if (!_httpClient.DefaultRequestHeaders.Contains("User-Agent"))
        {
            _httpClient.DefaultRequestHeaders.Add("User-Agent", "PrimeHomesAPI/1.0 (support@primehomes.com)");
        }
    }

    public async Task<LocationDetails?> GeocodeAddressAsync(string address)
    {
        if (string.IsNullOrWhiteSpace(address))
        {
            return null;
        }

        var trimmed = address.Trim();

        // 1. If Google Maps API Key is configured, attempt Google Maps Geocoding first
        var googleApiKey = _configuration["GoogleMaps:ApiKey"];
        if (!string.IsNullOrWhiteSpace(googleApiKey))
        {
            var googleResult = await GeocodeWithGoogleAsync(trimmed, googleApiKey);
            if (googleResult != null && googleResult.IsFound)
            {
                return googleResult;
            }
        }

        // 2. Default: OpenStreetMap Nominatim (Free, no API key required)
        return await GeocodeWithNominatimAsync(trimmed);
    }

    private async Task<LocationDetails?> GeocodeWithNominatimAsync(string address)
    {
        try
        {
            // 1. Attempt Nigeria-biased geocoding first (countrycodes=ng + Nigeria viewbox)
            var nigeriaUrl = $"https://nominatim.openstreetmap.org/search?q={Uri.EscapeDataString(address)}&countrycodes=ng&viewbox=2.67,4.27,14.68,13.89&bounded=0&format=json&addressdetails=1&limit=1";
            var result = await QueryNominatimUrlAsync(nigeriaUrl, address);
            if (result != null && result.IsFound)
            {
                return result;
            }

            // 2. If not found and address doesn't explicitly state Nigeria, retry with appended ", Nigeria"
            if (!address.Contains("Nigeria", StringComparison.OrdinalIgnoreCase))
            {
                var explicitNigeriaUrl = $"https://nominatim.openstreetmap.org/search?q={Uri.EscapeDataString(address + ", Nigeria")}&countrycodes=ng&format=json&addressdetails=1&limit=1";
                result = await QueryNominatimUrlAsync(explicitNigeriaUrl, address);
                if (result != null && result.IsFound)
                {
                    return result;
                }
            }

            // 3. Nigerian Address Progressive Relaxation:
            // OSM Nominatim often lacks micro-cadastral "Plot 14" or "Block 2" parcel numbers.
            // Strip the plot/flat/house prefix to find the street/neighborhood, while keeping the user's full plot address.
            var relaxed = System.Text.RegularExpressions.Regex.Replace(
                address, 
                @"^(?:Plot|Block|House|Flat|No\.?|Suite)\s+[0-9A-Za-z#\/\-]+\s*,?\s*", 
                "", 
                System.Text.RegularExpressions.RegexOptions.IgnoreCase).Trim();

            if (!string.Equals(relaxed, address, StringComparison.OrdinalIgnoreCase))
            {
                var relaxedUrl = $"https://nominatim.openstreetmap.org/search?q={Uri.EscapeDataString(relaxed)}&countrycodes=ng&viewbox=2.67,4.27,14.68,13.89&bounded=0&format=json&addressdetails=1&limit=1";
                result = await QueryNominatimUrlAsync(relaxedUrl, address);
                if (result != null && result.IsFound)
                {
                    result.FormattedAddress = address; // Retain exact Plot/House number for dispatch
                    return result;
                }

                // Try with "Lekki, Lagos" normalization if "Phase 1" was included
                var normalized = System.Text.RegularExpressions.Regex.Replace(relaxed, @"\bPhase\s+[0-9IVX]+\b,?\s*", "", System.Text.RegularExpressions.RegexOptions.IgnoreCase).Trim();
                var normUrl = $"https://nominatim.openstreetmap.org/search?q={Uri.EscapeDataString(normalized)}&countrycodes=ng&format=json&addressdetails=1&limit=1";
                result = await QueryNominatimUrlAsync(normUrl, address);
                if (result != null && result.IsFound)
                {
                    result.FormattedAddress = address;
                    return result;
                }
            }

            // 3b. Store / Merchant "at" relaxation (e.g. "Slot Systems at 25 Medical Road, Ikeja" -> "25 Medical Road, Ikeja")
            if (address.Contains(" at ", StringComparison.OrdinalIgnoreCase))
            {
                var atIndex = address.IndexOf(" at ", StringComparison.OrdinalIgnoreCase);
                var addressAfterAt = address.Substring(atIndex + 4).Trim();
                var atUrl = $"https://nominatim.openstreetmap.org/search?q={Uri.EscapeDataString(addressAfterAt)}&countrycodes=ng&format=json&addressdetails=1&limit=1";
                result = await QueryNominatimUrlAsync(atUrl, address);
                if (result != null && result.IsFound)
                {
                    result.FormattedAddress = address;
                    return result;
                }
            }


            // 4. Fallback: Unconstrained global search if specific international or edge-case address
            var globalUrl = $"https://nominatim.openstreetmap.org/search?q={Uri.EscapeDataString(address)}&format=json&addressdetails=1&limit=1";
            var fallbackResult = await QueryNominatimUrlAsync(globalUrl, address);
            if (fallbackResult != null && fallbackResult.IsFound)
            {
                return fallbackResult;
            }

            return new LocationDetails
            {
                Query = address,
                FormattedAddress = address,
                IsFound = false,
                Source = "OpenStreetMap (Nominatim)"
            };
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error geocoding address '{Address}' with Nominatim", address);
            return new LocationDetails
            {
                Query = address,
                FormattedAddress = address,
                IsFound = false,
                Source = "OpenStreetMap (Nominatim)"
            };
        }
    }

    private async Task<LocationDetails?> QueryNominatimUrlAsync(string requestUrl, string originalQuery)
    {
        var response = await _httpClient.GetAsync(requestUrl);
        if (!response.IsSuccessStatusCode)
        {
            _logger.LogWarning("Nominatim Geocoding returned status code {StatusCode} for URL {Url}", response.StatusCode, requestUrl);
            return null;
        }

        var results = await response.Content.ReadFromJsonAsync<List<NominatimResult>>();
        if (results == null || results.Count == 0)
        {
            return null;
        }

        var first = results[0];
        double.TryParse(first.Lat, NumberStyles.Float, CultureInfo.InvariantCulture, out var lat);
        double.TryParse(first.Lon, NumberStyles.Float, CultureInfo.InvariantCulture, out var lon);

        var district = first.Address?.Suburb ?? first.Address?.Neighbourhood ?? first.Address?.CityDistrict ?? first.Address?.Quarter ?? first.Address?.County;
        var city = district ?? first.Address?.City ?? first.Address?.Town ?? first.Address?.Village ?? first.Address?.Municipality;
        var state = first.Address?.State ?? (district != first.Address?.County ? first.Address?.County : null);

        var country = first.Address?.Country ?? "Nigeria";
        var postalCode = first.Address?.Postcode;

        return new LocationDetails
        {
            Query = originalQuery,
            FormattedAddress = !string.IsNullOrWhiteSpace(first.DisplayName) ? first.DisplayName : originalQuery,
            Latitude = lat,
            Longitude = lon,
            City = city,
            State = state,
            Country = country,
            PostalCode = postalCode,
            MapUrl = $"https://www.google.com/maps/search/?api=1&query={lat.ToString(CultureInfo.InvariantCulture)},{lon.ToString(CultureInfo.InvariantCulture)}",
            IsFound = true,
            Source = "OpenStreetMap (Nominatim)"
        };
    }

    private async Task<LocationDetails?> GeocodeWithGoogleAsync(string address, string apiKey)
    {
        try
        {
            // Nigeria region & component biasing
            var requestUrl = $"https://maps.googleapis.com/maps/api/geocode/json?address={Uri.EscapeDataString(address)}&region=ng&components=country:NG&key={apiKey}";
            var response = await _httpClient.GetAsync(requestUrl);
            if (!response.IsSuccessStatusCode) return null;

            var result = await response.Content.ReadFromJsonAsync<GoogleGeocodeResponse>();
            if (result == null || result.Status != "OK" || result.Results.Count == 0)
            {
                // Fallback without strict country component filter if edge case
                var fallbackUrl = $"https://maps.googleapis.com/maps/api/geocode/json?address={Uri.EscapeDataString(address)}&region=ng&key={apiKey}";
                var fallbackResp = await _httpClient.GetAsync(fallbackUrl);
                if (fallbackResp.IsSuccessStatusCode)
                {
                    result = await fallbackResp.Content.ReadFromJsonAsync<GoogleGeocodeResponse>();
                }
            }

            if (result == null || result.Status != "OK" || result.Results.Count == 0) return null;

            var first = result.Results[0];
            var lat = first.Geometry?.Location?.Lat ?? 0;
            var lon = first.Geometry?.Location?.Lng ?? 0;

            return new LocationDetails
            {
                Query = address,
                FormattedAddress = first.FormattedAddress ?? address,
                Latitude = lat,
                Longitude = lon,
                Country = "Nigeria",
                MapUrl = $"https://www.google.com/maps/search/?api=1&query={lat.ToString(CultureInfo.InvariantCulture)},{lon.ToString(CultureInfo.InvariantCulture)}",
                IsFound = true,
                Source = "Google Maps Platform"
            };
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Error using Google Geocoding for '{Address}'", address);
            return null;
        }
    }

    private class NominatimResult
    {
        [JsonPropertyName("lat")]
        public string Lat { get; set; } = string.Empty;

        [JsonPropertyName("lon")]
        public string Lon { get; set; } = string.Empty;

        [JsonPropertyName("display_name")]
        public string DisplayName { get; set; } = string.Empty;

        [JsonPropertyName("address")]
        public NominatimAddress? Address { get; set; }
    }

    private class NominatimAddress
    {
        [JsonPropertyName("city")]
        public string? City { get; set; }

        [JsonPropertyName("town")]
        public string? Town { get; set; }

        [JsonPropertyName("village")]
        public string? Village { get; set; }

        [JsonPropertyName("municipality")]
        public string? Municipality { get; set; }

        [JsonPropertyName("suburb")]
        public string? Suburb { get; set; }

        [JsonPropertyName("neighbourhood")]
        public string? Neighbourhood { get; set; }

        [JsonPropertyName("quarter")]
        public string? Quarter { get; set; }

        [JsonPropertyName("city_district")]
        public string? CityDistrict { get; set; }

        [JsonPropertyName("county")]
        public string? County { get; set; }

        [JsonPropertyName("state")]
        public string? State { get; set; }

        [JsonPropertyName("country")]
        public string? Country { get; set; }

        [JsonPropertyName("postcode")]
        public string? Postcode { get; set; }
    }


    private class GoogleGeocodeResponse
    {
        [JsonPropertyName("status")]
        public string Status { get; set; } = string.Empty;

        [JsonPropertyName("results")]
        public List<GoogleGeocodeResult> Results { get; set; } = new();
    }

    private class GoogleGeocodeResult
    {
        [JsonPropertyName("formatted_address")]
        public string? FormattedAddress { get; set; }

        [JsonPropertyName("geometry")]
        public GoogleGeometry? Geometry { get; set; }
    }

    private class GoogleGeometry
    {
        [JsonPropertyName("location")]
        public GoogleLatLng? Location { get; set; }
    }

    private class GoogleLatLng
    {
        [JsonPropertyName("lat")]
        public double Lat { get; set; }

        [JsonPropertyName("lng")]
        public double Lng { get; set; }
    }
}
