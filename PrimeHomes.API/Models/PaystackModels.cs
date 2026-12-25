using System.Text.Json.Serialization;

namespace PrimeHomes.API.Models;

public class PaystackInitRequest
{
    [JsonPropertyName("email")]
    public string Email { get; set; } = string.Empty;

    [JsonPropertyName("amount")]
    public long AmountKobo { get; set; } // Paystack amount is in Kobo (amount * 100)

    [JsonPropertyName("reference")]
    public string Reference { get; set; } = string.Empty;

    [JsonPropertyName("currency")]
    public string Currency { get; set; } = "NGN";

    [JsonPropertyName("callback_url")]
    public string? CallbackUrl { get; set; }

    [JsonPropertyName("metadata")]
    public Dictionary<string, object>? Metadata { get; set; }
}

public class PaystackInitResponse
{
    [JsonPropertyName("status")]
    public bool Status { get; set; }

    [JsonPropertyName("message")]
    public string Message { get; set; } = string.Empty;

    [JsonPropertyName("data")]
    public PaystackInitData? Data { get; set; }
}

public class PaystackInitData
{
    [JsonPropertyName("authorization_url")]
    public string AuthorizationUrl { get; set; } = string.Empty;

    [JsonPropertyName("access_code")]
    public string AccessCode { get; set; } = string.Empty;

    [JsonPropertyName("reference")]
    public string Reference { get; set; } = string.Empty;
}

public class PaystackVerifyResponse
{
    [JsonPropertyName("status")]
    public bool Status { get; set; }

    [JsonPropertyName("message")]
    public string Message { get; set; } = string.Empty;

    [JsonPropertyName("data")]
    public PaystackVerifyData? Data { get; set; }
}

public class PaystackVerifyData
{
    [JsonPropertyName("id")]
    public long Id { get; set; }

    [JsonPropertyName("status")]
    public string Status { get; set; } = string.Empty; // "success", "failed", "abandoned"

    [JsonPropertyName("reference")]
    public string Reference { get; set; } = string.Empty;

    [JsonPropertyName("amount")]
    public long AmountKobo { get; set; }

    [JsonPropertyName("gateway_response")]
    public string GatewayResponse { get; set; } = string.Empty;

    [JsonPropertyName("paid_at")]
    public DateTime? PaidAt { get; set; }

    [JsonPropertyName("channel")]
    public string? Channel { get; set; } // "card", "bank", "ussd", "qr", "eft"

    [JsonPropertyName("currency")]
    public string Currency { get; set; } = "NGN";

    [JsonPropertyName("customer")]
    public PaystackCustomer? Customer { get; set; }
}

public class PaystackCustomer
{
    [JsonPropertyName("id")]
    public long Id { get; set; }

    [JsonPropertyName("email")]
    public string Email { get; set; } = string.Empty;

    [JsonPropertyName("customer_code")]
    public string? CustomerCode { get; set; }
}

public class PaymentInitResult
{
    public bool Success { get; set; }
    public string Message { get; set; } = string.Empty;
    public int OrderId { get; set; }
    public string OrderNumber { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public long AmountKobo { get; set; }
    public string Reference { get; set; } = string.Empty;
    public string? AccessCode { get; set; }
    public string? AuthorizationUrl { get; set; }
    public string PublicKey { get; set; } = string.Empty;
    public string Currency { get; set; } = "NGN";
    public string Email { get; set; } = string.Empty;
    public bool IsSimulation { get; set; }
}

public class PaymentVerifyResult
{
    public bool Success { get; set; }
    public string Message { get; set; } = string.Empty;
    public string Reference { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public decimal AmountPaid { get; set; }
    public string? Channel { get; set; }
    public DateTime? PaidAt { get; set; }
    public Order? Order { get; set; }
}
