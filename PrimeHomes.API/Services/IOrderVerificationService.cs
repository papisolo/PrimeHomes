using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

public interface IOrderVerificationService
{
    Dictionary<string, string> ExtractSpecifications(string itemName, string? description = null, string? productType = null);
    List<string> IdentifyMissingClarifications(string itemName, string? productType, Dictionary<string, string> extractedSpecs);
    Task<PreDispatchVerificationResult> VerifyPreDispatchAsync(Order order, VerifyDispatchRequest request);
    Task<DisputeEvaluationResult> EvaluateDeliveryDisputeAsync(Order order, DisputeOrderRequest request);
    Task<(bool Success, string Message, Order? Order)> ConfirmDeliveryWithPinAsync(Order order, string pin);
    Task<(bool Success, string Message, Order? Order)> HandleMismatchDecisionAsync(Order order, ApproveMismatchRequest request);
}
