using System.Text.Json.Serialization;

namespace PrimeHomes.API.Models;

public class Order
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [JsonIgnore]
    public User? User { get; set; }

    public string OrderNumber { get; set; } = string.Empty;
    public decimal TotalAmount { get; set; }
    public string Status { get; set; } = "Confirmed"; // Confirmed, Processing, Shipped, Delivered, Cancelled
    public string DeliveryAddress { get; set; } = "Default Profile Address";
    public string? PickupAddress { get; set; } // The merchant/store address ordered from
    public double? PickupLatitude { get; set; }
    public double? PickupLongitude { get; set; }
    public double? DeliveryLatitude { get; set; }
    public double? DeliveryLongitude { get; set; }
    public double? DistanceKm { get; set; }
    public string ContactPhone { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Paystack payment integration fields
    public string PaymentStatus { get; set; } = "Pending"; // Pending, Paid, Failed
    public string? PaymentReference { get; set; }
    public string? PaymentMethod { get; set; } // card, bank_transfer, ussd, etc.
    public DateTime? PaidAt { get; set; }

    // AI Pre-Dispatch & Delivery Verification Fields ("Zero-Surprise Fulfillment")
    public string VerificationStatus { get; set; } = "PendingProof"; // PendingProof, Passed, FlaggedMismatch, BuyerApproved, DeliveryConfirmed, Disputed
    public string? PreDispatchPhotoBase64 { get; set; }
    public double? PreDispatchConfidence { get; set; }
    public string? PreDispatchAiNotes { get; set; }
    public DateTime? DispatchVerifiedAt { get; set; }
    public string? DeliveryPin { get; set; } // 4-digit handover confirmation PIN
    public string? DeliveryProofPhotoBase64 { get; set; }
    public string? DisputeReason { get; set; }
    public string? DisputeAiVerdict { get; set; }
    public string EscrowStatus { get; set; } = "Pending"; // Pending, Held, Released, Refunded

    public List<OrderItem> Items { get; set; } = new();
}

