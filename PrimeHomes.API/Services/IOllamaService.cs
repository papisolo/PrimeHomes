namespace PrimeHomes.API.Services;

public interface IOllamaService
{
    Task<string> GenerateAsync(string prompt);
}