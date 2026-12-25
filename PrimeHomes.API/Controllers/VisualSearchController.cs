using Microsoft.AspNetCore.Mvc;
using PrimeHomes.API.Models;
using PrimeHomes.API.Services;

namespace PrimeHomes.API.Controllers;

[ApiController]
[Route("api/visual")]
[Route("api/VisualSearch")]
public class VisualSearchController : ControllerBase
{
    private readonly IVisualSearchService _visualSearchService;
    private readonly ILogger<VisualSearchController> _logger;

    public VisualSearchController(
        IVisualSearchService visualSearchService,
        ILogger<VisualSearchController> logger)
    {
        _visualSearchService = visualSearchService;
        _logger = logger;
    }

    /// <summary>
    /// Analyze an uploaded photo or camera capture for Furniture & Interior matching or Gadget repair/replacement.
    /// </summary>
    [HttpPost("analyze")]
    public async Task<IActionResult> Analyze([FromBody] VisualSearchRequest request)
    {
        if (request == null || string.IsNullOrWhiteSpace(request.ImageBase64))
        {
            return BadRequest(new { message = "An image (Base64 encoded) is required for visual analysis." });
        }

        try
        {
            _logger.LogInformation("Processing visual search analysis. Mode: {Mode}, UserPrompt: {Prompt}", request.Mode, request.UserPrompt);
            var result = await _visualSearchService.AnalyzeImageAsync(request);
            return Ok(result);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error processing visual search request.");
            return StatusCode(500, new { message = "An error occurred during visual analysis.", error = ex.Message });
        }
    }
}
