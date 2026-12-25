using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

public interface IVisualSearchService
{
    Task<VisualSearchResponse> AnalyzeImageAsync(VisualSearchRequest request);
}

