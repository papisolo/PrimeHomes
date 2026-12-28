using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PrimeHomes.API.Data;
using PrimeHomes.API.Models;
using PrimeHomes.API.Services;

namespace PrimeHomes.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class PaymentController : ControllerBase
{
    private readonly IPaystackService _paystackService;
    private readonly AppDbContext _dbContext;
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _env;
    private readonly ILogger<PaymentController> _logger;

    public PaymentController(
        IPaystackService paystackService,
        AppDbContext dbContext,
        IConfiguration configuration,
        IWebHostEnvironment env,
        ILogger<PaymentController> logger)
    {
        _paystackService = paystackService;
        _dbContext = dbContext;
        _configuration = configuration;
        _env = env;
        _logger = logger;
    }

    [HttpGet("config")]
    public IActionResult GetConfig()
    {
        var publicKey = _paystackService.GetPublicKey();
        return Ok(new
        {
            publicKey,
            isTestMode = publicKey.StartsWith("pk_test_")
        });
    }

    [Authorize]
    [HttpPost("initialize/{orderId}")]
    public async Task<IActionResult> InitializePayment(int orderId, [FromBody] InitPaymentDto? request)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        var order = await _dbContext.Orders
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.Id == orderId && o.UserId == userId.Value);

        if (order == null)
        {
            return NotFound(new { message = $"Order with ID #{orderId} not found." });
        }

        if (order.PaymentStatus == "Paid")
        {
            return BadRequest(new { message = $"Order #{order.OrderNumber} has already been paid for.", order });
        }

        var user = await _dbContext.Users.FindAsync(userId.Value);
        var email = !string.IsNullOrWhiteSpace(request?.Email) 
            ? request.Email.Trim() 
            : (user?.Email ?? "customer@primehomes.com");

        var defaultOrigin = _configuration["App:FrontendUrl"]
            ?? Environment.GetEnvironmentVariable("FRONTEND_URL")
            ?? "http://localhost:5173";
        var callbackUrl = !string.IsNullOrWhiteSpace(request?.CallbackUrl)
            ? request.CallbackUrl
            : $"{defaultOrigin.TrimEnd('/')}/orders";

        var result = await _paystackService.InitializePaymentAsync(order, email, callbackUrl);
        if (!result.Success)
        {
            return BadRequest(result);
        }

        return Ok(result);
    }

    [HttpGet("verify/{reference}")]
    public async Task<IActionResult> VerifyPayment(string reference)
    {
        if (string.IsNullOrWhiteSpace(reference))
        {
            return BadRequest(new { message = "Payment reference is required." });
        }

        var result = await _paystackService.VerifyPaymentAsync(reference);
        if (!result.Success)
        {
            return BadRequest(result);
        }

        return Ok(result);
    }

    [AllowAnonymous]
    [HttpPost("webhook")]
    public async Task<IActionResult> PaystackWebhook()
    {
        try
        {
            using var reader = new StreamReader(Request.Body);
            var body = await reader.ReadToEndAsync();

            var secretKey = _configuration["Paystack:SecretKey"] 
                ?? Environment.GetEnvironmentVariable("PAYSTACK_SECRET_KEY") 
                ?? "sk_test_primehomes_sample_secret_key";

            // Validate HMAC-SHA512 signature
            var signatureHeader = Request.Headers["x-paystack-signature"].ToString();
            var isSampleKey = string.IsNullOrWhiteSpace(secretKey) || secretKey.Contains("sample", StringComparison.OrdinalIgnoreCase);

            if (!_env.IsDevelopment() && (isSampleKey || string.IsNullOrWhiteSpace(signatureHeader)))
            {
                _logger.LogWarning("Paystack webhook rejected: missing signature or unconfigured live key.");
                return Unauthorized();
            }

            if (!string.IsNullOrWhiteSpace(signatureHeader) && !isSampleKey)
            {
                using var hmac = new HMACSHA512(Encoding.UTF8.GetBytes(secretKey));
                var computedHash = Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes(body))).ToLowerInvariant();

                if (!string.Equals(computedHash, signatureHeader, StringComparison.OrdinalIgnoreCase))
                {
                    _logger.LogWarning("Paystack webhook signature mismatch. Request rejected.");
                    return Unauthorized();
                }
            }

            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;
            var eventType = root.GetProperty("event").GetString();

            if (eventType == "charge.success")
            {
                var data = root.GetProperty("data");
                var reference = data.GetProperty("reference").GetString();
                if (!string.IsNullOrWhiteSpace(reference))
                {
                    _logger.LogInformation("Processing Paystack webhook charge.success for ref: {Reference}", reference);
                    await _paystackService.VerifyPaymentAsync(reference);
                }
            }

            return Ok();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error processing Paystack webhook.");
            return Ok(); // Acknowledge to avoid webhook retry storm
        }
    }

    private int? GetCurrentUserId()
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirst("sub")?.Value;
        return int.TryParse(userIdClaim, out var id) ? id : null;
    }
}

public class InitPaymentDto
{
    public string? Email { get; set; }
    public string? CallbackUrl { get; set; }
}
