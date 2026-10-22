using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PrimeHomes.API.Data;
using PrimeHomes.API.Models;

namespace PrimeHomes.API.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class OrdersController : ControllerBase
{
    private readonly AppDbContext _dbContext;

    public OrdersController(AppDbContext dbContext)
    {
        _dbContext = dbContext;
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

        foreach (var item in request.Items)
        {
            var product = item.ProductId.HasValue ? await _dbContext.Products.FindAsync(item.ProductId.Value) : null;
            var unitPrice = product?.Price ?? (item.UnitPrice > 0 ? item.UnitPrice : 100.00m);
            var quantity = item.Quantity > 0 ? item.Quantity : 1;
            var lineTotal = unitPrice * quantity;
            totalAmount += lineTotal;

            orderItems.Add(new OrderItem
            {
                ProductId = product?.Id,
                ItemName = product?.Name ?? item.ItemName,
                UnitPrice = unitPrice,
                Quantity = quantity,
                TotalPrice = lineTotal
            });
        }

        var order = new Order
        {
            UserId = userId.Value,
            OrderNumber = orderNumber,
            TotalAmount = totalAmount,
            Status = "Confirmed",
            DeliveryAddress = string.IsNullOrWhiteSpace(request.DeliveryAddress) ? "Default Address" : request.DeliveryAddress.Trim(),
            ContactPhone = request.ContactPhone ?? string.Empty,
            Notes = request.Notes ?? string.Empty,
            CreatedAt = DateTime.UtcNow,
            Items = orderItems
        };

        _dbContext.Orders.Add(order);
        await _dbContext.SaveChangesAsync();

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

    private int? GetCurrentUserId()
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(userIdClaim, out var id) ? id : null;
    }
}

public record CreateOrderRequest(
    List<CreateOrderItemRequest> Items,
    string? DeliveryAddress,
    string? ContactPhone,
    string? Notes
);

public record CreateOrderItemRequest(
    int? ProductId,
    string ItemName,
    decimal UnitPrice,
    int Quantity
);
