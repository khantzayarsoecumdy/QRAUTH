package com.example.qrlogin.order;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class OrderDtos {

    private OrderDtos() {}

    public record LineRequest(
            @NotNull(message = "menuItemId is required")
            Long menuItemId,

            @NotNull(message = "Quantity is required")
            @Min(value = 1, message = "Quantity must be at least 1")
            @Max(value = OrderService.MAX_QUANTITY, message = "You can order at most {value} of one item")
            Integer quantity) {}

    public record PlaceOrderRequest(
            @NotEmpty(message = "Your cart is empty")
            @Size(max = 50, message = "An order can contain at most {max} different items")
            List<@Valid @NotNull LineRequest> items,

            @Size(max = 300, message = "Note must be at most {max} characters")
            String note) {}

    public record UpdateStatusRequest(@NotNull(message = "status is required") OrderStatus status) {}

    public record LineDto(Long menuItemId, String name, BigDecimal unitPrice, int quantity, BigDecimal lineTotal) {

        static LineDto from(OrderLine l) {
            return new LineDto(l.getMenuItemId(), l.getName(), l.getUnitPrice(), l.getQuantity(), l.getLineTotal());
        }
    }

    public record OrderDto(
            Long id,
            Long customerId,
            String customerUsername,
            String customerName,
            OrderStatus status,
            String note,
            BigDecimal total,
            Instant createdAt,
            Instant updatedAt,
            List<LineDto> lines) {

        public static OrderDto from(FoodOrder o) {
            return new OrderDto(o.getId(), o.getCustomerId(), o.getCustomerUsername(), o.getCustomerName(),
                    o.getStatus(), o.getNote(), o.getTotal(), o.getCreatedAt(), o.getUpdatedAt(),
                    o.getLines().stream().map(LineDto::from).toList());
        }
    }
}
