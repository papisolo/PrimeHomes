using PrimeHomes.API.Models;

namespace PrimeHomes.API.Services;

public interface IJwtService
{
    string GenerateToken(User user);
}
