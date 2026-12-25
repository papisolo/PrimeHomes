using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Net.Mail;
using System.Text;
using System.Text.RegularExpressions;
using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

/// <summary>
/// Dispatches off-app order alerts:
/// - Admin alerts: Email only (Resend API or SMTP).
/// - Vendor alerts: SMS / WhatsApp only (Termii or Twilio) using Vendor.PhoneNumber.
/// </summary>
public class OrderAlertService : IOrderAlertService
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly ILogger<OrderAlertService> _logger;

    public OrderAlertService(
        HttpClient httpClient,
        IConfiguration configuration,
        ILogger<OrderAlertService> logger)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _logger = logger;
    }

    public Task NotifyOrderPlacedAsync(Order order, IEnumerable<Vendor> matchedVendors)
    {
        return DispatchAllAlertsAsync(order, matchedVendors, isPaymentConfirmed: false);
    }

    public Task NotifyPaymentConfirmedAsync(Order order, IEnumerable<Vendor> matchedVendors)
    {
        return DispatchAllAlertsAsync(order, matchedVendors, isPaymentConfirmed: true);
    }

    private async Task DispatchAllAlertsAsync(Order order, IEnumerable<Vendor> matchedVendors, bool isPaymentConfirmed)
    {
        var vendorList = matchedVendors?.DistinctBy(v => v.Id).ToList() ?? new List<Vendor>();
        var itemsSummary = order.Items != null && order.Items.Count > 0
            ? string.Join(", ", order.Items.Select(i => $"{i.ItemName} x{i.Quantity} (₦{i.TotalPrice:N0})"))
            : "Custom Order";

        var adminSubject = isPaymentConfirmed
            ? $"💳 PAID Order #{order.OrderNumber} (₦{order.TotalAmount:N2}) — PrimeHomes"
            : $"🛒 New Order #{order.OrderNumber} (₦{order.TotalAmount:N2}) — PrimeHomes";

        var adminBody = new StringBuilder();
        adminBody.AppendLine(isPaymentConfirmed
            ? $"Paystack payment confirmed (funds held in Escrow) for Order #{order.OrderNumber}."
            : $"A new order (#{order.OrderNumber}) has been placed on PrimeHomes.");
        adminBody.AppendLine();
        adminBody.AppendLine($"Items: {itemsSummary}");
        adminBody.AppendLine($"Total: ₦{order.TotalAmount:N2}");
        if (!string.IsNullOrWhiteSpace(order.PickupAddress))
            adminBody.AppendLine($"Pickup / Store: {order.PickupAddress}");
        adminBody.AppendLine($"Delivery Address: {order.DeliveryAddress}");
        if (!string.IsNullOrWhiteSpace(order.ContactPhone))
            adminBody.AppendLine($"Customer Phone: {order.ContactPhone}");
        if (vendorList.Count > 0)
            adminBody.AppendLine($"Matched Vendors: {string.Join(", ", vendorList.Select(v => v.StoreName))}");
        else
            adminBody.AppendLine("Fulfillment: External Store / Courier Procurement");

        _logger.LogInformation("Order Alert [{Event}]: Order #{OrderNumber} | Total ₦{Total:N2} | Vendors: {VendorCount}",
            isPaymentConfirmed ? "Paid" : "Placed", order.OrderNumber, order.TotalAmount, vendorList.Count);

        var tasks = new List<Task>
        {
            SendAdminEmailAsync(adminSubject, adminBody.ToString().Trim())
        };

        // Vendor alerts via SMS / WhatsApp only
        foreach (var vendor in vendorList)
        {
            if (string.IsNullOrWhiteSpace(vendor.PhoneNumber)) continue;

            var vendorSmsText = isPaymentConfirmed
                ? $"PrimeHomes PAID Order #{order.OrderNumber}: {itemsSummary} (₦{order.TotalAmount:N0}). Deliver to: {order.DeliveryAddress}. Upload Proof-of-Pack before dispatch."
                : $"PrimeHomes New Order #{order.OrderNumber}: {itemsSummary} (₦{order.TotalAmount:N0}). Deliver to: {order.DeliveryAddress}. Open Vendor Alerts to confirm & upload Proof-of-Pack.";

            tasks.Add(SendSmsOrWhatsAppAsync(vendor.PhoneNumber, vendorSmsText));
        }

        await Task.WhenAll(tasks);
    }

    private async Task SendAdminEmailAsync(string subject, string plainBody)
    {
        var adminEmail = GetSetting("Notifications:AdminEmail", "ADMIN_NOTIFICATION_EMAIL");
        if (string.IsNullOrWhiteSpace(adminEmail)) return;

        // 1. Resend HTTP API
        var resendKey = GetSetting("Notifications:ResendApiKey", "RESEND_API_KEY");
        var fromEmail = GetSetting("Notifications:FromEmail", "NOTIFICATIONS_FROM_EMAIL") ?? "orders@primehomes.ng";

        if (!string.IsNullOrWhiteSpace(resendKey))
        {
            try
            {
                using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(8));
                using var req = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails");
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", resendKey);
                req.Content = JsonContent.Create(new
                {
                    from = fromEmail,
                    to = new[] { adminEmail },
                    subject,
                    text = plainBody
                });

                var resp = await _httpClient.SendAsync(req, cts.Token);
                if (!resp.IsSuccessStatusCode)
                {
                    var err = await resp.Content.ReadAsStringAsync(cts.Token);
                    _logger.LogWarning("Resend admin email failed ({StatusCode}): {Error}", resp.StatusCode, err);
                }
                return;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to send Resend admin email to {AdminEmail}", adminEmail);
            }
        }

        // 2. Fallback to standard SMTP (Gmail / Zoho / Brevo / Mailgun SMTP)
        var smtpHost = GetSetting("Notifications:SmtpHost", "SMTP_HOST");
        var smtpUser = GetSetting("Notifications:SmtpUser", "SMTP_USER");
        var smtpPass = GetSetting("Notifications:SmtpPassword", "SMTP_PASSWORD");
        if (string.IsNullOrWhiteSpace(smtpHost) || string.IsNullOrWhiteSpace(smtpUser) || string.IsNullOrWhiteSpace(smtpPass))
        {
            return;
        }

        try
        {
            var smtpPort = int.TryParse(GetSetting("Notifications:SmtpPort", "SMTP_PORT"), out var p) ? p : 587;
            using var client = new SmtpClient(smtpHost, smtpPort)
            {
                Credentials = new NetworkCredential(smtpUser, smtpPass),
                EnableSsl = true,
                Timeout = 8000
            };

            using var message = new MailMessage(fromEmail, adminEmail, subject, plainBody);
            await client.SendMailAsync(message);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to send SMTP admin email to {AdminEmail}", adminEmail);
        }
    }

    private async Task SendSmsOrWhatsAppAsync(string phoneNumber, string messageText)
    {
        var normalizedIntl = NormalizeNigerianPhone(phoneNumber);
        if (string.IsNullOrWhiteSpace(normalizedIntl)) return;

        // 1. Termii (Nigerian SMS & WhatsApp gateway)
        var termiiKey = GetSetting("Notifications:TermiiApiKey", "TERMII_API_KEY");
        if (!string.IsNullOrWhiteSpace(termiiKey))
        {
            try
            {
                using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(8));
                var termiiBase = (GetSetting("Notifications:TermiiBaseUrl", "TERMII_BASE_URL") ?? "https://v3.api.termii.com").TrimEnd('/');
                var senderId = GetSetting("Notifications:TermiiSenderId", "TERMII_SENDER_ID") ?? "PrimeHomes";
                var channel = GetSetting("Notifications:TermiiChannel", "TERMII_CHANNEL") ?? "generic"; // "generic" or "whatsapp"

                var resp = await _httpClient.PostAsJsonAsync($"{termiiBase}/api/sms/send", new
                {
                    to = normalizedIntl.TrimStart('+'),
                    from = senderId,
                    sms = messageText,
                    type = "plain",
                    channel,
                    api_key = termiiKey
                }, cts.Token);

                if (!resp.IsSuccessStatusCode)
                {
                    var err = await resp.Content.ReadAsStringAsync(cts.Token);
                    _logger.LogWarning("Termii alert to {Phone} failed ({StatusCode}): {Error}", normalizedIntl, resp.StatusCode, err);
                }
                return;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to send Termii alert to {Phone}", normalizedIntl);
            }
        }

        // 2. Twilio (SMS or WhatsApp)
        var twilioSid = GetSetting("Notifications:TwilioAccountSid", "TWILIO_ACCOUNT_SID");
        var twilioToken = GetSetting("Notifications:TwilioAuthToken", "TWILIO_AUTH_TOKEN");
        var twilioFrom = GetSetting("Notifications:TwilioFromNumber", "TWILIO_FROM_NUMBER");
        if (string.IsNullOrWhiteSpace(twilioSid) || string.IsNullOrWhiteSpace(twilioToken) || string.IsNullOrWhiteSpace(twilioFrom))
        {
            return;
        }

        try
        {
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(8));
            var toNumber = twilioFrom.StartsWith("whatsapp:", StringComparison.OrdinalIgnoreCase)
                ? $"whatsapp:{normalizedIntl}"
                : normalizedIntl;

            var url = $"https://api.twilio.com/2010-04-01/Accounts/{twilioSid}/Messages.json";
            using var req = new HttpRequestMessage(HttpMethod.Post, url);
            var authBytes = Encoding.ASCII.GetBytes($"{twilioSid}:{twilioToken}");
            req.Headers.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(authBytes));
            req.Content = new FormUrlEncodedContent(new[]
            {
                new KeyValuePair<string, string>("To", toNumber),
                new KeyValuePair<string, string>("From", twilioFrom),
                new KeyValuePair<string, string>("Body", messageText)
            });

            var resp = await _httpClient.SendAsync(req, cts.Token);
            if (!resp.IsSuccessStatusCode)
            {
                var err = await resp.Content.ReadAsStringAsync(cts.Token);
                _logger.LogWarning("Twilio alert to {Phone} failed ({StatusCode}): {Error}", toNumber, resp.StatusCode, err);
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to send Twilio alert to {Phone}", normalizedIntl);
        }
    }

    private string? GetSetting(string configKey, string envFallback)
    {
        var val = _configuration[configKey];
        if (!string.IsNullOrWhiteSpace(val)) return val.Trim();
        var envVal = Environment.GetEnvironmentVariable(envFallback);
        return string.IsNullOrWhiteSpace(envVal) ? null : envVal.Trim();
    }

    private static string NormalizeNigerianPhone(string raw)
    {
        var digits = Regex.Replace(raw ?? string.Empty, @"[^\d+]", "");
        if (string.IsNullOrWhiteSpace(digits)) return string.Empty;
        if (digits.StartsWith("+")) return digits;
        if (digits.StartsWith("234") && digits.Length >= 13) return $"+{digits}";
        if (digits.StartsWith("0") && digits.Length == 11) return $"+234{digits[1..]}";
        return $"+{digits}";
    }
}
