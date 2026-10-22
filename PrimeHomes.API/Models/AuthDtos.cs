namespace PrimeHomes.API.Models;

public record RegisterRequest(
    string Username,
    string Email,
    string Password,
    string FullName
);

public record LoginRequest(
    string UsernameOrEmail,
    string Password
);

public record AuthResponse(
    string Token,
    int UserId,
    string Username,
    string Email,
    string FullName,
    string Role
);

public record UserDto(
    int Id,
    string Username,
    string Email,
    string FullName,
    string Role,
    DateTime CreatedAt
);
