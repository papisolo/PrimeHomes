using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

public interface IWebProductSearchService
{
    Task<List<WebProductResult>> SearchRelatedProductsAsync(
        string productQuery, 
        int maxResults = 5,
        double? userLat = null,
        double? userLon = null,
        string? userCity = null);
}

