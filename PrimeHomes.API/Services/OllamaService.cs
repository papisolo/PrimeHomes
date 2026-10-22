using System.Net.Http.Json;
using System.Text.Json;

namespace PrimeHomes.API.Services;

public class OllamaService : IOllamaService
{
    private readonly HttpClient _httpClient;
    private readonly ILogger<OllamaService> _logger;
    private readonly string _model;

    public OllamaService(HttpClient httpClient, IConfiguration configuration, ILogger<OllamaService> logger)
    {
        _httpClient = httpClient;
        _logger = logger;
        _model = configuration["Ollama:Model"] ?? "qwen2.5:1.5b";
    }

    public async Task<string> GenerateAsync(string prompt)
    {
        try
        {
            var request = new
            {
                model = _model,
                prompt = prompt,
                stream = false,
                options = new
                {
                    temperature = 0.7,
                    top_p = 0.9
                }
            };

            var response = await _httpClient.PostAsJsonAsync("api/generate", request);

            if (!response.IsSuccessStatusCode)
            {
                var errorText = await response.Content.ReadAsStringAsync();
                _logger.LogWarning("Ollama returned non-success code {StatusCode}: {Error}", response.StatusCode, errorText);
                return string.Empty;
            }

            var result = await response.Content.ReadFromJsonAsync<OllamaResponse>();
            return result?.Response?.Trim() ?? string.Empty;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to communicate with Ollama at {BaseAddress}", _httpClient.BaseAddress);
            return string.Empty;
        }
    }

    private class OllamaResponse
    {
        public string Response { get; set; } = string.Empty;
    }
}