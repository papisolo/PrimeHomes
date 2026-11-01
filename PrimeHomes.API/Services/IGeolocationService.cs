using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

public interface IGeolocationService
{
    Task<LocationDetails?> GeocodeAddressAsync(string address);
}
