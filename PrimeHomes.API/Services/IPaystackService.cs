using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

public interface IPaystackService
{
    string GetPublicKey();
    Task<PaymentInitResult> InitializePaymentAsync(Order order, string userEmail, string? callbackUrl = null);
    Task<PaymentVerifyResult> VerifyPaymentAsync(string reference);
}
