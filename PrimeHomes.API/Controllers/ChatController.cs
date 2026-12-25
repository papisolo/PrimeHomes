using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PrimeHomes.API.Data;
using PrimeHomes.API.Models;
using PrimeHomes.API.Services;

namespace PrimeHomes.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ChatController : ControllerBase
{
    private readonly IAIOrderService _aiOrderService;
    private readonly ILlmService _llmService;
    private readonly AppDbContext _dbContext;

    public ChatController(IAIOrderService aiOrderService, ILlmService llmService, AppDbContext dbContext)
    {
        _aiOrderService = aiOrderService;
        _llmService = llmService;
        _dbContext = dbContext;
    }

    [HttpGet("provider")]
    public IActionResult GetProviderInfo()
    {
        return Ok(new
        {
            provider = _llmService.ProviderName,
            model = _llmService.ModelName,
            isConfigured = _llmService.IsConfigured
        });
    }

    [HttpPost]
    public async Task<IActionResult> Chat([FromBody] ChatRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Message))
        {
            return BadRequest(new { message = "Message content is required." });
        }

        var userId = await GetCurrentUserIdAsync();

        var response = await _aiOrderService.ProcessChatAsync(
            userId,
            request.Message,
            request.DeliveryAddress,
            request.PickupAddress,
            request.ContactPhone,
            request.Notes,
            request.ConfirmOrder,
            request.SelectedVendorId,
            request.ConfirmedSpecifications
        );

        return Ok(response);
    }

    [HttpGet("history")]
    public async Task<IActionResult> GetHistory()
    {
        var userId = await GetCurrentUserIdAsync();
        if (!userId.HasValue)
        {
            return Ok(new List<ChatMessage>());
        }

        var messages = await _dbContext.ChatMessages
            .Where(m => m.UserId == userId.Value)
            .OrderBy(m => m.CreatedAt)
            .Take(50)
            .ToListAsync();

        return Ok(messages);
    }

    [HttpDelete("history")]
    public async Task<IActionResult> ClearHistory()
    {
        var userId = await GetCurrentUserIdAsync();
        if (!userId.HasValue)
        {
            return Unauthorized();
        }

        var messages = await _dbContext.ChatMessages
            .Where(m => m.UserId == userId.Value)
            .ToListAsync();

        _dbContext.ChatMessages.RemoveRange(messages);
        await _dbContext.SaveChangesAsync();

        return Ok(new { message = "Chat history cleared successfully." });
    }

    private async Task<int?> GetCurrentUserIdAsync()
    {
        // 1. Check ClaimsPrincipal User
        var claim = User.Claims.FirstOrDefault(c => 
            c.Type == ClaimTypes.NameIdentifier || 
            c.Type == "sub" || 
            c.Type.EndsWith("/nameidentifier"))?.Value;
            
        if (int.TryParse(claim, out var id))
        {
            return id;
        }

        // 2. Check HttpContext.AuthenticateAsync
        try
        {
            var authResult = await HttpContext.AuthenticateAsync(JwtBearerDefaults.AuthenticationScheme);
            if (authResult?.Principal != null)
            {
                var idClaim = authResult.Principal.Claims.FirstOrDefault(c => 
                    c.Type == ClaimTypes.NameIdentifier || 
                    c.Type == "sub" || 
                    c.Type.EndsWith("/nameidentifier"))?.Value;
                    
                if (int.TryParse(idClaim, out var authId))
                {
                    return authId;
                }
            }
        }
        catch { }

        // 3. Direct Authorization Bearer header parsing
        try
        {
            var authHeader = Request.Headers.Authorization.ToString();
            if (!string.IsNullOrWhiteSpace(authHeader) && authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            {
                var token = authHeader["Bearer ".Length..].Trim();
                var handler = new System.IdentityModel.Tokens.Jwt.JwtSecurityTokenHandler();
                if (handler.CanReadToken(token))
                {
                    var jwt = handler.ReadJwtToken(token);
                    var subClaim = jwt.Claims.FirstOrDefault(c => 
                        c.Type == ClaimTypes.NameIdentifier || 
                        c.Type == "nameid" || 
                        c.Type == "sub" || 
                        c.Type.EndsWith("/nameidentifier"))?.Value;
                        
                    if (int.TryParse(subClaim, out var jwtId))
                    {
                        return jwtId;
                    }
                }
            }
        }
        catch { }

        return null;
    }
}