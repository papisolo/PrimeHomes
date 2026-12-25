namespace PrimeHomes.API.Services;

public interface ILlmService
{
    string ProviderName { get; }
    string ModelName { get; }
    bool IsConfigured { get; }
    Task<string> GenerateAsync(string prompt, string? imageBase64 = null);
}
