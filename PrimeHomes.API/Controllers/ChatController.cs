using System.Security.Claims;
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
    private readonly AppDbContext _dbContext;

    public ChatController(IAIOrderService aiOrderService, AppDbContext dbContext)
    {
        _aiOrderService = aiOrderService;
        _dbContext = dbContext;
    }

    [HttpPost]
    public async Task<IActionResult> Chat([FromBody] ChatRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Message))
        {
            return BadRequest(new { message = "Message content is required." });
        }

        var userId = GetCurrentUserId();

        var response = await _aiOrderService.ProcessChatAsync(
            userId,
            request.Message,
            request.DeliveryAddress,
            request.PickupAddress,
            request.ContactPhone,
            request.Notes
        );

        return Ok(response);

    }

    [HttpGet("history")]
    public async Task<IActionResult> GetHistory()
    {
        var userId = GetCurrentUserId();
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
        var userId = GetCurrentUserId();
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

    private int? GetCurrentUserId()
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(userIdClaim, out var id) ? id : null;
    }
}