namespace PrimeHomes.API.Models;

public class OrderConfirmationPreview
{
    public string ItemName { get; set; } = string.Empty;
    public int Quantity { get; set; } = 1;
    public decimal UnitPrice { get; set; }
    public decimal TotalAmount { get; set; }
    public int? VendorId { get; set; }
    public string? StoreName { get; set; }
    public string? PickupAddress { get; set; }
    public string? DeliveryAddress { get; set; }
    public double? ExactMatchRate { get; set; }
    public string? ReferenceImageUrl { get; set; }
    public Dictionary<string, string> LockedSpecifications { get; set; } = new();
    public List<string> MissingClarifications { get; set; } = new();
    public string ConfirmPrompt { get; set; } = string.Empty;
}

public class VerifyDispatchRequest
{
    public string PhotoBase64 { get; set; } = string.Empty;
    public string? ObservedLabelOrNotes { get; set; } // Optional OCR text, IMEI, serial, color, or packing note
}

public class VerificationChecklistItem
{
    public string Field { get; set; } = string.Empty;
    public string Expected { get; set; } = string.Empty;
    public string Observed { get; set; } = string.Empty;
    public string Status { get; set; } = "Match"; // "Match" | "Warning" | "Mismatch"
}

public class PreDispatchVerificationResult
{
    public int OrderId { get; set; }
    public string OrderNumber { get; set; } = string.Empty;
    public bool Passed { get; set; }
    public string VerificationStatus { get; set; } = string.Empty;
    public string OrderStatus { get; set; } = string.Empty;
    public double ConfidenceScore { get; set; }
    public string? DeliveryPin { get; set; }
    public string Summary { get; set; } = string.Empty;
    public List<VerificationChecklistItem> Checklist { get; set; } = new();
}

public class ApproveMismatchRequest
{
    public bool ApproveSubstitution { get; set; }
    public string? CustomerNote { get; set; }
}

public class ConfirmDeliveryRequest
{
    public string Pin { get; set; } = string.Empty;
}

public class DisputeOrderRequest
{
    public string PhotoBase64 { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
}

public class DisputeEvaluationResult
{
    public int OrderId { get; set; }
    public string OrderNumber { get; set; } = string.Empty;
    public string VerificationStatus { get; set; } = string.Empty;
    public string EscrowStatus { get; set; } = string.Empty;
    public string Verdict { get; set; } = string.Empty;
    public bool MismatchConfirmed { get; set; }
    public List<VerificationChecklistItem> ComparisonBreakdown { get; set; } = new();
}
