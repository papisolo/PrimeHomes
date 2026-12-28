using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using PrimeHomes.API.Data;
using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

public class PaystackService : IPaystackService
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly AppDbContext _dbContext;
    private readonly IOrderAlertService _orderAlertService;
    private readonly IWebHostEnvironment _env;
    private readonly ILogger<PaystackService> _logger;

    public PaystackService(
        HttpClient httpClient,
        IConfiguration configuration,
        AppDbContext dbContext,
        IOrderAlertService orderAlertService,
        IWebHostEnvironment env,
        ILogger<PaystackService> logger)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _dbContext = dbContext;
        _orderAlertService = orderAlertService;
        _env = env;
        _logger = logger;

        var baseUrl = _configuration["Paystack:BaseUrl"] ?? "https://api.paystack.co/";
        if (!_httpClient.BaseAddress?.ToString().StartsWith("http") ?? true)
        {
            _httpClient.BaseAddress = new Uri(baseUrl);
        }
    }

    public string GetPublicKey()
    {
        return _configuration["Paystack:PublicKey"] 
            ?? Environment.GetEnvironmentVariable("PAYSTACK_PUBLIC_KEY") 
            ?? "pk_test_primehomes_sample_public_key";
    }

    private string GetSecretKey()
    {
        return _configuration["Paystack:SecretKey"] 
            ?? Environment.GetEnvironmentVariable("PAYSTACK_SECRET_KEY") 
            ?? "sk_test_primehomes_sample_secret_key";
    }

    private bool IsSampleKey(string key)
    {
        return string.IsNullOrWhiteSpace(key) || 
               key.Contains("sample", StringComparison.OrdinalIgnoreCase) || 
               key.Contains("xxxx", StringComparison.OrdinalIgnoreCase);
    }

    public async Task<PaymentInitResult> InitializePaymentAsync(Order order, string userEmail, string? callbackUrl = null)
    {
        var secretKey = GetSecretKey();
        var publicKey = GetPublicKey();
        var amountKobo = (long)Math.Round(order.TotalAmount * 100);
        var reference = $"PH-PAY-{Guid.NewGuid().ToString("N")[..12].ToUpperInvariant()}";

        // Save generated reference on the order
        order.PaymentReference = reference;
        await _dbContext.SaveChangesAsync();

        var result = new PaymentInitResult
        {
            OrderId = order.Id,
            OrderNumber = order.OrderNumber,
            Amount = order.TotalAmount,
            AmountKobo = amountKobo,
            Reference = reference,
            PublicKey = publicKey,
            Email = userEmail,
            Currency = "NGN"
        };

        // If using placeholder/sample test key: allow simulated checkout ONLY in Development
        if (IsSampleKey(secretKey))
        {
            if (!_env.IsDevelopment())
            {
                _logger.LogError("Paystack: Live or valid test Paystack__SecretKey is missing in {Env}.", _env.EnvironmentName);
                result.Success = false;
                result.Message = "Payment gateway is not configured for live transactions.";
                return result;
            }

            _logger.LogInformation("Paystack: Sample key in use. Initializing simulated test transaction for Order #{OrderNumber}", order.OrderNumber);
            result.Success = true;
            result.IsSimulation = true;
            result.AccessCode = $"sim_access_{reference}";
            result.AuthorizationUrl = $"https://checkout.paystack.com/simulated/{reference}";
            result.Message = "Simulated Paystack transaction initialized. Use real test keys in appsettings.json for live Paystack gateway.";
            return result;
        }

        try
        {
            var request = new HttpRequestMessage(HttpMethod.Post, "transaction/initialize");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", secretKey);

            var payload = new PaystackInitRequest
            {
                Email = userEmail,
                AmountKobo = amountKobo,
                Reference = reference,
                Currency = "NGN",
                CallbackUrl = callbackUrl,
                Metadata = new Dictionary<string, object>
                {
                    { "orderId", order.Id },
                    { "orderNumber", order.OrderNumber },
                    { "customerName", order.User?.FullName ?? "SendAI Customer" }
                }
            };

            request.Content = JsonContent.Create(payload);

            var response = await _httpClient.SendAsync(request);
            if (response.IsSuccessStatusCode)
            {
                var content = await response.Content.ReadFromJsonAsync<PaystackInitResponse>();
                if (content != null && content.Status && content.Data != null)
                {
                    result.Success = true;
                    result.AccessCode = content.Data.AccessCode;
                    result.AuthorizationUrl = content.Data.AuthorizationUrl;
                    result.Message = content.Message;
                    return result;
                }
            }

            var errBody = await response.Content.ReadAsStringAsync();
            _logger.LogWarning("Paystack initialization failed with status {StatusCode}: {ErrorBody}", response.StatusCode, errBody);

            if (!_env.IsDevelopment())
            {
                result.Success = false;
                result.Message = $"Paystack rejected transaction initialization (HTTP {(int)response.StatusCode}).";
                return result;
            }

            // Development-only fallback simulation
            result.Success = true;
            result.IsSimulation = true;
            result.AccessCode = $"fallback_{reference}";
            result.AuthorizationUrl = $"https://checkout.paystack.com/simulated/{reference}";
            result.Message = "Paystack gateway in simulation mode. Verified checkout ready.";
            return result;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Exception while communicating with Paystack API.");
            if (!_env.IsDevelopment())
            {
                result.Success = false;
                result.Message = "Unable to reach Paystack gateway. Please try again shortly.";
                return result;
            }

            result.Success = true;
            result.IsSimulation = true;
            result.AccessCode = $"sim_{reference}";
            result.AuthorizationUrl = $"https://checkout.paystack.com/simulated/{reference}";
            result.Message = "Paystack connection simulated for testing.";
            return result;
        }
    }

    public async Task<PaymentVerifyResult> VerifyPaymentAsync(string reference)
    {
        var secretKey = GetSecretKey();

        var order = await _dbContext.Orders
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.PaymentReference == reference);

        if (order == null)
        {
            return new PaymentVerifyResult
            {
                Success = false,
                Message = $"No order found matching payment reference '{reference}'.",
                Reference = reference,
                Status = "not_found"
            };
        }

        // Already paid
        if (order.PaymentStatus == "Paid")
        {
            return new PaymentVerifyResult
            {
                Success = true,
                Message = "Payment already verified and confirmed.",
                Reference = reference,
                Status = "success",
                AmountPaid = order.TotalAmount,
                Channel = order.PaymentMethod ?? "card",
                PaidAt = order.PaidAt,
                Order = order
            };
        }

        // Check if this is a simulated test-key payment (Development only) or live Paystack API verification
        if (IsSampleKey(secretKey))
        {
            if (!_env.IsDevelopment())
            {
                return new PaymentVerifyResult
                {
                    Success = false,
                    Message = "Live Paystack verification key is not configured.",
                    Reference = reference,
                    Status = "configuration_error",
                    Order = order
                };
            }

            // Verify and mark paid (funds held in escrow until Delivery PIN confirmation)
            order.PaymentStatus = "Paid";
            order.EscrowStatus = "Held";
            order.Status = "Processing"; // Move from Confirmed to Processing now that funds are received
            order.PaymentMethod = "paystack_inline_card";
            order.PaidAt = DateTime.UtcNow;

            await _dbContext.SaveChangesAsync();
            await NotifyPaymentConfirmedSafeAsync(order);

            _logger.LogInformation("Order #{OrderNumber} successfully verified and paid via Paystack (Ref: {Ref})", order.OrderNumber, reference);

            return new PaymentVerifyResult
            {
                Success = true,
                Message = "Payment verified successfully via Paystack.",
                Reference = reference,
                Status = "success",
                AmountPaid = order.TotalAmount,
                Channel = order.PaymentMethod,
                PaidAt = order.PaidAt,
                Order = order
            };
        }

        try
        {
            var request = new HttpRequestMessage(HttpMethod.Get, $"transaction/verify/{Uri.EscapeDataString(reference)}");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", secretKey);

            var response = await _httpClient.SendAsync(request);
            if (response.IsSuccessStatusCode)
            {
                var content = await response.Content.ReadFromJsonAsync<PaystackVerifyResponse>();
                if (content != null && content.Status && content.Data != null)
                {
                    if (content.Data.Status == "success")
                    {
                        var expectedKobo = (long)Math.Round(order.TotalAmount * 100);
                        if (content.Data.AmountKobo < expectedKobo)
                        {
                            _logger.LogWarning(
                                "Paystack amount mismatch for Order #{OrderNumber}: paid {PaidKobo} kobo < expected {ExpectedKobo} kobo.",
                                order.OrderNumber, content.Data.AmountKobo, expectedKobo);
                            return new PaymentVerifyResult
                            {
                                Success = false,
                                Message = "Verified payment amount is less than the order total.",
                                Reference = reference,
                                Status = "amount_mismatch",
                                Order = order
                            };
                        }

                        order.PaymentStatus = "Paid";
                        order.EscrowStatus = "Held";
                        order.Status = "Processing";
                        order.PaymentMethod = content.Data.Channel ?? "paystack_card";
                        order.PaidAt = content.Data.PaidAt ?? DateTime.UtcNow;

                        await _dbContext.SaveChangesAsync();
                        await NotifyPaymentConfirmedSafeAsync(order);

                        return new PaymentVerifyResult
                        {
                            Success = true,
                            Message = "Payment successfully verified by Paystack.",
                            Reference = reference,
                            Status = "success",
                            AmountPaid = content.Data.AmountKobo / 100m,
                            Channel = content.Data.Channel,
                            PaidAt = order.PaidAt,
                            Order = order
                        };
                    }
                    else
                    {
                        order.PaymentStatus = "Failed";
                        await _dbContext.SaveChangesAsync();
                        await NotifyPaymentConfirmedSafeAsync(order);

                        return new PaymentVerifyResult
                        {
                            Success = false,
                            Message = $"Payment verification returned status '{content.Data.Status}'.",
                            Reference = reference,
                            Status = content.Data.Status,
                            Order = order
                        };
                    }
                }
            }

            var errBody = await response.Content.ReadAsStringAsync();
            _logger.LogWarning("Paystack verification API returned status {StatusCode}: {ErrorBody}", response.StatusCode, errBody);

            return new PaymentVerifyResult
            {
                Success = false,
                Message = "Paystack verification request could not be validated.",
                Reference = reference,
                Status = "verification_error",
                Order = order
            };
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error while verifying Paystack transaction with reference '{Reference}'", reference);
            return new PaymentVerifyResult
            {
                Success = false,
                Message = "An unexpected error occurred during payment verification.",
                Reference = reference,
                Status = "error",
                Order = order
            };
        }
    }

    private async Task NotifyPaymentConfirmedSafeAsync(Order order)
    {
        try
        {
            var vendorIds = order.Items
                .Where(i => i.VendorId.HasValue)
                .Select(i => i.VendorId!.Value)
                .Distinct()
                .ToList();

            var vendors = vendorIds.Count > 0
                ? await _dbContext.Vendors.AsNoTracking().Where(v => vendorIds.Contains(v.Id)).ToListAsync()
                : new List<Vendor>();

            if (vendors.Count == 0 && !string.IsNullOrWhiteSpace(order.PickupAddress))
            {
                vendors = await _dbContext.Vendors.AsNoTracking()
                    .Where(v => v.IsActive && (order.PickupAddress.Contains(v.StoreName) || order.PickupAddress.Contains(v.Address)))
                    .ToListAsync();
            }

            await _orderAlertService.NotifyPaymentConfirmedAsync(order, vendors);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to dispatch payment confirmation alerts for Order #{OrderNumber}", order.OrderNumber);
        }
    }
}
