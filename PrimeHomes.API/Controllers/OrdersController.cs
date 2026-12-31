using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PrimeHomes.API.Data;
using PrimeHomes.API.Models;
using PrimeHomes.API.Services;

namespace PrimeHomes.API.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class OrdersController : ControllerBase
{
    private readonly AppDbContext _dbContext;
    private readonly IOrderVerificationService _verificationService;
    private readonly IOrderAlertService _orderAlertService;
    private readonly ILogger<OrdersController> _logger;

    public OrdersController(
        AppDbContext dbContext,
        IOrderVerificationService verificationService,
        IOrderAlertService orderAlertService,
        ILogger<OrdersController> logger)
    {
        _dbContext = dbContext;
        _verificationService = verificationService;
        _orderAlertService = orderAlertService;
        _logger = logger;
    }

    [HttpGet]
    public async Task<IActionResult> GetUserOrders()
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        var orders = await _dbContext.Orders
            .Where(o => o.UserId == userId.Value)
            .Include(o => o.Items)
            .ThenInclude(i => i.Product)
            .OrderByDescending(o => o.CreatedAt)
            .ToListAsync();

        return Ok(orders);
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> GetOrderById(int id)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        var order = await _dbContext.Orders
            .Include(o => o.Items)
            .ThenInclude(i => i.Product)
            .FirstOrDefaultAsync(o => o.Id == id && o.UserId == userId.Value);

        if (order == null)
        {
            return NotFound(new { message = "Order not found." });
        }

        return Ok(order);
    }

    [HttpPost]
    public async Task<IActionResult> CreateOrder([FromBody] CreateOrderRequest request)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        if (request.Items == null || request.Items.Count == 0)
        {
            return BadRequest(new { message = "At least one item is required to place an order." });
        }

        var orderNumber = $"PH-{Random.Shared.Next(100000, 999999)}";
        decimal totalAmount = 0;
        var orderItems = new List<OrderItem>();
        Vendor? primaryMatchedVendor = null;

        var activeVendors = await _dbContext.Vendors.Where(v => v.IsActive).ToListAsync();

        foreach (var item in request.Items)
        {
            var product = item.ProductId.HasValue ? await _dbContext.Products.FindAsync(item.ProductId.Value) : null;
            var vendor = item.VendorId.HasValue
                ? activeVendors.FirstOrDefault(v => v.Id == item.VendorId.Value)
                : (product == null
                    ? activeVendors.FirstOrDefault(v =>
                        (string.IsNullOrWhiteSpace(request.PickupAddress) ||
                         request.PickupAddress.Contains(v.StoreName, StringComparison.OrdinalIgnoreCase) ||
                         v.Address.Contains(request.PickupAddress, StringComparison.OrdinalIgnoreCase)) &&
                        (string.Equals(v.ProductName, item.ItemName, StringComparison.OrdinalIgnoreCase) ||
                         v.ProductName.Contains(item.ItemName, StringComparison.OrdinalIgnoreCase) ||
                         item.ItemName.Contains(v.ProductName, StringComparison.OrdinalIgnoreCase)))
                    : null);

            primaryMatchedVendor ??= vendor;

            var itemName = product?.Name ?? vendor?.ProductName ?? item.ItemName;
            var unitPrice = product?.Price ?? vendor?.Price ?? (item.UnitPrice > 0 ? item.UnitPrice : 100.00m);
            var quantity = item.Quantity > 0 ? Math.Min(item.Quantity, 1000) : 1;
            if (string.IsNullOrWhiteSpace(itemName))
            {
                return BadRequest(new { message = "Each order item must include a valid item name." });
            }
            var lineTotal = unitPrice * quantity;
            totalAmount += lineTotal;

            var specs = _verificationService.ExtractSpecifications(
                itemName,
                vendor?.ProductDescription ?? product?.Description ?? request.Notes,
                vendor?.ProductType ?? product?.Category);

            orderItems.Add(new OrderItem
            {
                ProductId = product?.Id,
                VendorId = vendor?.Id,
                ItemName = itemName,
                ReferenceImageUrl = vendor?.ImageUrl ?? product?.ImageUrl,
                SpecificationsJson = JsonSerializer.Serialize(specs),
                UnitPrice = unitPrice,
                Quantity = quantity,
                TotalPrice = lineTotal
            });
        }

        var resolvedPickup = !string.IsNullOrWhiteSpace(request.PickupAddress)
            ? request.PickupAddress.Trim()
            : primaryMatchedVendor?.Address;

        var order = new Order
        {
            UserId = userId.Value,
            OrderNumber = orderNumber,
            TotalAmount = totalAmount,
            Status = "Confirmed",
            VerificationStatus = "PendingProof",
            EscrowStatus = "Pending",
            DeliveryAddress = string.IsNullOrWhiteSpace(request.DeliveryAddress) ? "Default Address" : request.DeliveryAddress.Trim(),
            PickupAddress = resolvedPickup,
            ContactPhone = request.ContactPhone ?? string.Empty,
            Notes = request.Notes ?? string.Empty,
            CreatedAt = DateTime.UtcNow,
            Items = orderItems
        };

        _dbContext.Orders.Add(order);
        await _dbContext.SaveChangesAsync();

        // Dispatch real-time Vendor Notification + External Alerts if any order item matches a registered vendor
        var notifiedVendors = new List<Vendor>();
        try
        {
            var notifiedVendorIds = new HashSet<int>();

            foreach (var item in order.Items)
            {
                var matchedVendor = (item.VendorId.HasValue
                        ? activeVendors.FirstOrDefault(v => v.Id == item.VendorId.Value)
                        : null)
                    ?? activeVendors.FirstOrDefault(v =>
                        string.Equals(v.ProductName, item.ItemName, StringComparison.OrdinalIgnoreCase) ||
                        v.ProductName.Contains(item.ItemName, StringComparison.OrdinalIgnoreCase) ||
                        item.ItemName.Contains(v.ProductName, StringComparison.OrdinalIgnoreCase));

                if (matchedVendor != null && !notifiedVendorIds.Contains(matchedVendor.Id))
                {
                    notifiedVendorIds.Add(matchedVendor.Id);
                    notifiedVendors.Add(matchedVendor);

                    var notif = new VendorNotification
                    {
                        VendorId = matchedVendor.Id,
                        OrderId = order.Id,
                        Title = $"New Order #{order.OrderNumber} Received!",
                        Message = $"Order #{order.OrderNumber} placed for '{item.ItemName}' (Qty: {item.Quantity}). Destination: {order.DeliveryAddress}.",
                        NotificationType = "NewOrder",
                        CustomerDestination = order.DeliveryAddress,
                        TransitDistanceKm = order.DistanceKm,
                        IsRead = false,
                        CreatedAt = DateTime.UtcNow
                    };
                    _dbContext.VendorNotifications.Add(notif);
                }
            }

            if (notifiedVendorIds.Count > 0)
            {
                await _dbContext.SaveChangesAsync();
                _logger.LogInformation("Dispatched {Count} vendor notifications for Order #{OrderNumber}", notifiedVendorIds.Count, order.OrderNumber);
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to create vendor notification for Order #{OrderNumber}", order.OrderNumber);
        }

        try
        {
            await _orderAlertService.NotifyOrderPlacedAsync(order, notifiedVendors);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "External order alerts failed for Order #{OrderNumber}", order.OrderNumber);
        }

        return CreatedAtAction(nameof(GetOrderById), new { id = order.Id }, order);
    }

    [HttpPut("{id}/cancel")]
    public async Task<IActionResult> CancelOrder(int id)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        var order = await _dbContext.Orders.FirstOrDefaultAsync(o => o.Id == id && o.UserId == userId.Value);
        if (order == null)
        {
            return NotFound(new { message = "Order not found." });
        }

        if (order.Status == "Cancelled")
        {
            return BadRequest(new { message = "Order is already cancelled." });
        }

        order.Status = "Cancelled";
        await _dbContext.SaveChangesAsync();

        return Ok(new { message = "Order cancelled successfully.", order });
    }

    /// <summary>
    /// Vendor uploads live Proof-of-Pack photo before dispatch; AI verifies item/specs match the order.
    /// </summary>
    [AllowAnonymous]
    [HttpPost("{id}/verify-dispatch")]
    public async Task<IActionResult> VerifyPreDispatch(int id, [FromBody] VerifyDispatchRequest request)
    {
        if (string.IsNullOrWhiteSpace(request?.PhotoBase64))
        {
            return BadRequest(new { message = "A packing photo (Base64) is required for AI Proof-of-Pack verification." });
        }

        var order = await _dbContext.Orders
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.Id == id);

        if (order == null)
        {
            return NotFound(new { message = $"Order with ID #{id} not found." });
        }

        if (order.Status == "Cancelled")
        {
            return BadRequest(new { message = "Cannot verify dispatch for a cancelled order." });
        }

        var result = await _verificationService.VerifyPreDispatchAsync(order, request);
        return Ok(result);
    }

    /// <summary>
    /// Customer approves substitution or cancels an order flagged with a pre-dispatch mismatch.
    /// </summary>
    [HttpPost("{id}/approve-mismatch")]
    public async Task<IActionResult> ApproveOrRejectMismatch(int id, [FromBody] ApproveMismatchRequest request)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        var order = await _dbContext.Orders
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.Id == id && o.UserId == userId.Value);

        if (order == null)
        {
            return NotFound(new { message = "Order not found." });
        }

        var (success, message, updatedOrder) = await _verificationService.HandleMismatchDecisionAsync(order, request);
        if (!success)
        {
            return BadRequest(new { message, order = updatedOrder });
        }

        return Ok(new { message, order = updatedOrder });
    }

    /// <summary>
    /// Customer confirms exact item arrived using the 4-digit Delivery PIN, releasing escrow to the vendor.
    /// </summary>
    [HttpPost("{id}/confirm-delivery")]
    public async Task<IActionResult> ConfirmDelivery(int id, [FromBody] ConfirmDeliveryRequest request)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        if (string.IsNullOrWhiteSpace(request?.Pin))
        {
            return BadRequest(new { message = "Delivery PIN is required." });
        }

        var order = await _dbContext.Orders
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.Id == id && o.UserId == userId.Value);

        if (order == null)
        {
            return NotFound(new { message = "Order not found." });
        }

        var (success, message, updatedOrder) = await _verificationService.ConfirmDeliveryWithPinAsync(order, request.Pin);
        if (!success)
        {
            return BadRequest(new { message, order = updatedOrder });
        }

        return Ok(new { message, order = updatedOrder });
    }

    /// <summary>
    /// Customer reports receiving a wrong or damaged item with an arrival photo; AI arbitrates against ordered specs and packing proof.
    /// </summary>
    [HttpPost("{id}/dispute")]
    public async Task<IActionResult> DisputeOrder(int id, [FromBody] DisputeOrderRequest request)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        if (string.IsNullOrWhiteSpace(request?.Reason))
        {
            return BadRequest(new { message = "Please describe what differs from your order." });
        }

        var order = await _dbContext.Orders
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.Id == id && o.UserId == userId.Value);

        if (order == null)
        {
            return NotFound(new { message = "Order not found." });
        }

        var result = await _verificationService.EvaluateDeliveryDisputeAsync(order, request);
        return Ok(result);
    }

    private int? GetCurrentUserId()
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirst("sub")?.Value;
        return int.TryParse(userIdClaim, out var id) ? id : null;
    }
}

public record CreateOrderRequest(
    List<CreateOrderItemRequest> Items,
    string? DeliveryAddress,
    string? ContactPhone,
    string? Notes,
    string? PickupAddress = null
);

public record CreateOrderItemRequest(
    int? ProductId,
    string ItemName,
    decimal UnitPrice,
    int Quantity,
    int? VendorId = null
);
