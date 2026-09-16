namespace PrimeHomes.API.Services;

public interface IAIService
{
    Task<string> GetResponseAsync(string message);
}