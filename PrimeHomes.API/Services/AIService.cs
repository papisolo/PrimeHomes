#pragma warning disable OPENAI001

using OpenAI.Responses;

namespace PrimeHomes.API.Services;

public class AIService : IAIService
{
    private readonly ResponsesClient _client;

    public AIService()
    {
        var apiKey = Environment.GetEnvironmentVariable("OPENAI_API_KEY");

        if (string.IsNullOrWhiteSpace(apiKey))
        {
            throw new InvalidOperationException(
                "OPENAI_API_KEY environment variable is not configured.");
        }

        _client = new ResponsesClient(apiKey);
    }

    public async Task<string> GetResponseAsync(string message)
    {
        var response = await _client.CreateResponseAsync(
            "gpt-5.2",
            message);

        return response.Value.GetOutputText();
    }
}

#pragma warning restore OPENAI001