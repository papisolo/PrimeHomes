using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;

namespace PrimeHomes.API.Services;

/// <summary>
/// Cost-effective, provider-agnostic LLM & Vision service.
/// Defaults to Google Gemini (gemini-3.5-flash-lite via the v1 Interactions API)
/// and supports OpenAI-compatible endpoints (Groq, DeepSeek, OpenAI) or local Ollama via config.
/// </summary>
public class ConfigurableLlmService : ILlmService
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly ILogger<ConfigurableLlmService> _logger;

    public string ProviderName { get; }
    public string ModelName { get; }
    public bool IsConfigured { get; }

    public ConfigurableLlmService(
        HttpClient httpClient,
        IConfiguration configuration,
        ILogger<ConfigurableLlmService> logger)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _logger = logger;

        ProviderName = (_configuration["AI:Provider"]
            ?? Environment.GetEnvironmentVariable("AI_PROVIDER")
            ?? "Gemini").Trim();

        if (ProviderName.Equals("Gemini", StringComparison.OrdinalIgnoreCase))
        {
            ModelName = _configuration["AI:Gemini:Model"]
                ?? Environment.GetEnvironmentVariable("GEMINI_MODEL")
                ?? "gemini-3.5-flash-lite";
            IsConfigured = !string.IsNullOrWhiteSpace(GetGeminiApiKey());
        }
        else if (ProviderName.Equals("OpenAICompatible", StringComparison.OrdinalIgnoreCase))
        {
            ModelName = _configuration["AI:OpenAICompatible:Model"]
                ?? Environment.GetEnvironmentVariable("OPENAI_MODEL")
                ?? "llama-3.1-8b-instant";
            IsConfigured = !string.IsNullOrWhiteSpace(GetOpenAICompatibleKey());
        }
        else
        {
            ProviderName = "Ollama";
            ModelName = _configuration["AI:Ollama:Model"]
                ?? _configuration["Ollama:Model"]
                ?? "qwen2.5:1.5b";
            IsConfigured = true;
        }
    }

    public async Task<string> GenerateAsync(string prompt, string? imageBase64 = null)
    {
        if (string.IsNullOrWhiteSpace(prompt)) return string.Empty;

        if (ProviderName.Equals("Gemini", StringComparison.OrdinalIgnoreCase))
        {
            var result = await GenerateWithGeminiAsync(prompt, imageBase64);
            if (!string.IsNullOrWhiteSpace(result)) return result;

            // Optional fallback if an OpenAI-compatible key or local Ollama fallback is enabled
            if (!string.IsNullOrWhiteSpace(GetOpenAICompatibleKey()))
            {
                return await GenerateWithOpenAICompatibleAsync(prompt, imageBase64);
            }

            if (_configuration.GetValue<bool>("AI:EnableLocalOllamaFallback"))
            {
                return await GenerateWithOllamaAsync(prompt, imageBase64);
            }

            return string.Empty;
        }

        if (ProviderName.Equals("OpenAICompatible", StringComparison.OrdinalIgnoreCase))
        {
            return await GenerateWithOpenAICompatibleAsync(prompt, imageBase64);
        }

        return await GenerateWithOllamaAsync(prompt, imageBase64);
    }

    private async Task<string> GenerateWithGeminiAsync(string prompt, string? imageBase64)
    {
        var apiKey = GetGeminiApiKey();
        if (string.IsNullOrWhiteSpace(apiKey))
        {
            _logger.LogDebug("Gemini API key (GEMINI_API_KEY or AI:Gemini:ApiKey) is not set; using deterministic fallback logic.");
            return string.Empty;
        }

        try
        {
            var baseUrl = (_configuration["AI:Gemini:BaseUrl"] ?? "https://generativelanguage.googleapis.com").TrimEnd('/');
            var endpoint = $"{baseUrl}/v1/interactions";

            var inputBlocks = new List<object>
            {
                new { type = "text", text = prompt }
            };

            if (!string.IsNullOrWhiteSpace(imageBase64) && TryParseBase64Image(imageBase64, out var mimeType, out var rawBase64))
            {
                inputBlocks.Add(new
                {
                    type = "image",
                    mime_type = mimeType,
                    data = rawBase64
                });
            }

            var payload = new
            {
                model = ModelName,
                input = inputBlocks,
                store = false
            };

            using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);
            request.Headers.Add("x-goog-api-key", apiKey);
            request.Headers.Add("Api-Revision", "2026-05-20");
            request.Content = JsonContent.Create(payload);

            var response = await _httpClient.SendAsync(request);
            if (!response.IsSuccessStatusCode)
            {
                var err = await response.Content.ReadAsStringAsync();
                _logger.LogWarning("Gemini Interactions API returned {StatusCode}: {Error}", response.StatusCode, err);
                return string.Empty;
            }

            var doc = await response.Content.ReadFromJsonAsync<JsonElement>();
            return ExtractGeminiText(doc);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to communicate with Gemini Interactions API.");
            return string.Empty;
        }
    }

    private async Task<string> GenerateWithOpenAICompatibleAsync(string prompt, string? imageBase64)
    {
        var apiKey = GetOpenAICompatibleKey();
        if (string.IsNullOrWhiteSpace(apiKey))
        {
            return string.Empty;
        }

        try
        {
            var baseUrl = (_configuration["AI:OpenAICompatible:BaseUrl"] ?? "https://api.groq.com/openai/v1").TrimEnd('/');
            var endpoint = $"{baseUrl}/chat/completions";
            var model = _configuration["AI:OpenAICompatible:Model"] ?? "llama-3.1-8b-instant";

            object userContent;
            if (!string.IsNullOrWhiteSpace(imageBase64) && TryParseBase64Image(imageBase64, out var mimeType, out var rawBase64))
            {
                userContent = new object[]
                {
                    new { type = "text", text = prompt },
                    new { type = "image_url", image_url = new { url = $"data:{mimeType};base64,{rawBase64}" } }
                };
            }
            else
            {
                userContent = prompt;
            }

            var payload = new
            {
                model,
                messages = new[]
                {
                    new { role = "user", content = userContent }
                }
            };

            using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);
            request.Content = JsonContent.Create(payload);

            var response = await _httpClient.SendAsync(request);
            if (!response.IsSuccessStatusCode)
            {
                var err = await response.Content.ReadAsStringAsync();
                _logger.LogWarning("OpenAI-compatible API returned {StatusCode}: {Error}", response.StatusCode, err);
                return string.Empty;
            }

            var doc = await response.Content.ReadFromJsonAsync<JsonElement>();
            if (doc.TryGetProperty("choices", out var choices) && choices.GetArrayLength() > 0)
            {
                var first = choices[0];
                if (first.TryGetProperty("message", out var msg) && msg.TryGetProperty("content", out var content))
                {
                    return content.GetString()?.Trim() ?? string.Empty;
                }
            }

            return string.Empty;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to communicate with OpenAI-compatible AI endpoint.");
            return string.Empty;
        }
    }

    private async Task<string> GenerateWithOllamaAsync(string prompt, string? imageBase64)
    {
        try
        {
            var baseUrl = (_configuration["AI:Ollama:BaseUrl"]
                ?? _configuration["Ollama:BaseUrl"]
                ?? "http://localhost:11434/").TrimEnd('/');

            var visionModel = _configuration["AI:Ollama:VisionModel"] ?? _configuration["Ollama:VisionModel"];
            if (!string.IsNullOrWhiteSpace(imageBase64) && string.IsNullOrWhiteSpace(visionModel))
            {
                // Skip image payload on text-only local models (e.g. qwen2.5:1.5b) so heuristic/deterministic fallback handles it immediately
                return string.Empty;
            }

            var model = string.IsNullOrWhiteSpace(imageBase64)
                ? (_configuration["AI:Ollama:Model"] ?? _configuration["Ollama:Model"] ?? "qwen2.5:1.5b")
                : visionModel!;

            object requestBody = !string.IsNullOrWhiteSpace(imageBase64) && TryParseBase64Image(imageBase64, out _, out var rawBase64)
                ? new { model, prompt, images = new[] { rawBase64 }, stream = false }
                : new { model, prompt, stream = false };

            var response = await _httpClient.PostAsJsonAsync($"{baseUrl}/api/generate", requestBody);
            if (!response.IsSuccessStatusCode)
            {
                return string.Empty;
            }

            var doc = await response.Content.ReadFromJsonAsync<JsonElement>();
            if (doc.TryGetProperty("response", out var textProp))
            {
                return textProp.GetString()?.Trim() ?? string.Empty;
            }

            return string.Empty;
        }
        catch (Exception ex)
        {
            _logger.LogDebug(ex, "Local Ollama endpoint unavailable.");
            return string.Empty;
        }
    }

    private string? GetGeminiApiKey()
    {
        var cfgKey = _configuration["AI:Gemini:ApiKey"];
        if (!string.IsNullOrWhiteSpace(cfgKey)) return cfgKey.Trim();

        return Environment.GetEnvironmentVariable("GEMINI_API_KEY")
            ?? Environment.GetEnvironmentVariable("GOOGLE_API_KEY");
    }

    private string? GetOpenAICompatibleKey()
    {
        var cfgKey = _configuration["AI:OpenAICompatible:ApiKey"];
        if (!string.IsNullOrWhiteSpace(cfgKey)) return cfgKey.Trim();

        return Environment.GetEnvironmentVariable("GROQ_API_KEY")
            ?? Environment.GetEnvironmentVariable("DEEPSEEK_API_KEY")
            ?? Environment.GetEnvironmentVariable("OPENAI_API_KEY");
    }

    private static string ExtractGeminiText(JsonElement doc)
    {
        var sb = new StringBuilder();

        if (doc.TryGetProperty("steps", out var steps) && steps.ValueKind == JsonValueKind.Array)
        {
            foreach (var step in steps.EnumerateArray())
            {
                var stepType = step.TryGetProperty("type", out var t)
                    ? t.GetString()
                    : (step.TryGetProperty("step_type", out var st) ? st.GetString() : null);

                if (string.Equals(stepType, "model_output", StringComparison.OrdinalIgnoreCase) &&
                    step.TryGetProperty("content", out var contentArr) &&
                    contentArr.ValueKind == JsonValueKind.Array)
                {
                    foreach (var part in contentArr.EnumerateArray())
                    {
                        if (part.TryGetProperty("text", out var textProp))
                        {
                            var txt = textProp.GetString();
                            if (!string.IsNullOrWhiteSpace(txt)) sb.AppendLine(txt);
                        }
                    }
                }
            }
        }
        else if (doc.TryGetProperty("outputs", out var outputs) && outputs.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in outputs.EnumerateArray())
            {
                if (item.TryGetProperty("text", out var textProp))
                {
                    var txt = textProp.GetString();
                    if (!string.IsNullOrWhiteSpace(txt)) sb.AppendLine(txt);
                }
            }
        }

        return sb.ToString().Trim();
    }

    private static bool TryParseBase64Image(string input, out string mimeType, out string rawBase64)
    {
        mimeType = "image/jpeg";
        rawBase64 = string.Empty;

        if (string.IsNullOrWhiteSpace(input)) return false;

        var trimmed = input.Trim();
        if (trimmed.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
        {
            var semi = trimmed.IndexOf(';');
            var b64Idx = trimmed.IndexOf("base64,", StringComparison.OrdinalIgnoreCase);
            if (semi > 5) mimeType = trimmed[5..semi];
            if (b64Idx >= 0) trimmed = trimmed[(b64Idx + 7)..].Trim();
        }

        try
        {
            var bytes = Convert.FromBase64String(trimmed);
            if (bytes.Length < 16) return false;
            rawBase64 = trimmed;
            return true;
        }
        catch
        {
            return false;
        }
    }
}
