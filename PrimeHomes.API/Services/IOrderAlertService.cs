using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

public interface IOrderAlertService
{
    Task NotifyOrderPlacedAsync(Order order, IEnumerable<Vendor> matchedVendors);
    Task NotifyPaymentConfirmedAsync(Order order, IEnumerable<Vendor> matchedVendors);
}
