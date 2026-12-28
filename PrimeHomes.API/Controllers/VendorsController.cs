using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PrimeHomes.API.Data;
using PrimeHomes.API.Models;
using PrimeHomes.API.Services;

namespace PrimeHomes.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class VendorsController : ControllerBase
{
    private readonly AppDbContext _dbContext;
    private readonly IGeolocationService _geolocationService;
    private readonly IOrderVerificationService _verificationService;
    private readonly ILogger<VendorsController> _logger;

    public VendorsController(
        AppDbContext dbContext,
        IGeolocationService geolocationService,
        IOrderVerificationService verificationService,
        ILogger<VendorsController> logger)
    {
        _dbContext = dbContext;
        _geolocationService = geolocationService;
        _verificationService = verificationService;
        _logger = logger;
    }

    /// <summary>
    /// Register a new vendor with store details, location, and product offerings.
    /// </summary>
    [HttpPost("register")]
    public async Task<IActionResult> RegisterVendor([FromBody] VendorRegisterDto dto)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        // 1. Geocode vendor address to obtain latitude and longitude
        double? latitude = null;
        double? longitude = null;
        string resolvedAddress = dto.Address.Trim();

        try
        {
            var geo = await _geolocationService.GeocodeAddressAsync(resolvedAddress);
            if (geo != null && geo.IsFound)
            {
                latitude = geo.Latitude;
                longitude = geo.Longitude;
                if (!string.IsNullOrWhiteSpace(geo.FormattedAddress))
                {
                    resolvedAddress = geo.FormattedAddress;
                }
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to geocode vendor address: {Address}", dto.Address);
        }

        // 2. Extract structured specifications to prevent downstream variant ambiguity
        var extractedSpecs = _verificationService.ExtractSpecifications(
            dto.ProductName.Trim(),
            dto.ProductDescription.Trim(),
            dto.ProductType.Trim());

        var specsJson = !string.IsNullOrWhiteSpace(dto.SpecificationsJson)
            ? dto.SpecificationsJson.Trim()
            : JsonSerializer.Serialize(extractedSpecs);

        // 3. Create Vendor entity
        var vendor = new Vendor
        {
            VendorName = dto.VendorName.Trim(),
            StoreName = dto.StoreName.Trim(),
            Address = resolvedAddress,
            ProductName = dto.ProductName.Trim(),
            ProductType = dto.ProductType.Trim(),
            ProductDescription = dto.ProductDescription.Trim(),
            Price = dto.Price,
            PhoneNumber = dto.PhoneNumber?.Trim(),
            Email = dto.Email?.Trim(),
            ImageUrl = !string.IsNullOrWhiteSpace(dto.ImageUrl)
                ? dto.ImageUrl.Trim()
                : Vendor.ResolveDefaultImageUrl(dto.ProductName, dto.ProductType),
            SpecificationsJson = specsJson,
            Latitude = latitude,
            Longitude = longitude,
            Rating = 4.8,
            ExactMatchRate = 100.0,
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.Vendors.Add(vendor);
        await _dbContext.SaveChangesAsync();

        _logger.LogInformation("New vendor registered successfully: {StoreName} (ID: {VendorId})", vendor.StoreName, vendor.Id);

        return CreatedAtAction(nameof(GetVendorById), new { id = vendor.Id }, vendor);
    }

    /// <summary>
    /// List vendors with optional search query and product type filter.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> GetVendors([FromQuery] string? query = null, [FromQuery] string? type = null)
    {
        var q = _dbContext.Vendors.Where(v => v.IsActive).AsQueryable();

        if (!string.IsNullOrWhiteSpace(type) && !type.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            q = q.Where(v => v.ProductType.ToLower() == type.ToLower());
        }

        if (!string.IsNullOrWhiteSpace(query))
        {
            var term = query.ToLower();
            q = q.Where(v =>
                v.StoreName.ToLower().Contains(term) ||
                v.VendorName.ToLower().Contains(term) ||
                v.ProductName.ToLower().Contains(term) ||
                v.ProductType.ToLower().Contains(term) ||
                v.ProductDescription.ToLower().Contains(term) ||
                v.Address.ToLower().Contains(term));
        }

        var vendors = await q
            .OrderByDescending(v => v.CreatedAt)
            .Take(50)
            .ToListAsync();

        return Ok(vendors);
    }

    /// <summary>
    /// Get single vendor by ID.
    /// </summary>
    [HttpGet("{id}")]
    public async Task<IActionResult> GetVendorById(int id)
    {
        var vendor = await _dbContext.Vendors.FindAsync(id);
        if (vendor == null)
        {
            return NotFound(new { message = $"Vendor with ID {id} not found." });
        }

        return Ok(vendor);
    }

    /// <summary>
    /// Get list of available product types/categories from registered vendors.
    /// </summary>
    [HttpGet("types")]
    public async Task<IActionResult> GetProductTypes()
    {
        var types = await _dbContext.Vendors
            .Where(v => v.IsActive && !string.IsNullOrWhiteSpace(v.ProductType))
            .Select(v => v.ProductType)
            .Distinct()
            .ToListAsync();

        return Ok(types);
    }

    /// <summary>
    /// Retrieve notifications dispatched to a specific vendor.
    /// </summary>
    [HttpGet("{id}/notifications")]
    public async Task<IActionResult> GetVendorNotifications(int id)
    {
        var vendor = await _dbContext.Vendors.FindAsync(id);
        if (vendor == null)
        {
            return NotFound(new { message = $"Vendor with ID {id} not found." });
        }

        var notifications = await _dbContext.VendorNotifications
            .Include(n => n.Order)
                .ThenInclude(o => o!.Items)
            .Where(n => n.VendorId == id)
            .OrderByDescending(n => n.CreatedAt)
            .Take(50)
            .ToListAsync();

        return Ok(notifications);
    }

    /// <summary>
    /// Retrieve all recent vendor notifications across all stores.
    /// </summary>
    [HttpGet("notifications")]
    public async Task<IActionResult> GetAllVendorNotifications([FromQuery] int limit = 20)
    {
        var notifications = await _dbContext.VendorNotifications
            .Include(n => n.Vendor)
            .Include(n => n.Order)
                .ThenInclude(o => o!.Items)
            .OrderByDescending(n => n.CreatedAt)
            .Take(limit)
            .ToListAsync();

        return Ok(notifications);
    }

    /// <summary>
    /// Mark a vendor notification as read.
    /// </summary>
    [HttpPut("notifications/{id}/read")]
    public async Task<IActionResult> MarkNotificationRead(int id)
    {
        var notification = await _dbContext.VendorNotifications.FindAsync(id);
        if (notification == null)
        {
            return NotFound(new { message = $"Notification with ID {id} not found." });
        }

        notification.IsRead = true;
        await _dbContext.SaveChangesAsync();

        return Ok(notification);
    }
}

