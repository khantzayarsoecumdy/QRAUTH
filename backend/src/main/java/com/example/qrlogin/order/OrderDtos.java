package com.example.qrlogin.order;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.DecimalMin;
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
            Integer quantity,

            @Size(max = 50, message = "Too many options selected")
            List<@NotNull Long> selectedOptionIds,

            @Size(max = 300, message = "Item note must be at most 300 characters")
            String note) {}

    public record PlaceOrderRequest(
            @NotEmpty(message = "Your cart is empty")
            @Size(max = 50, message = "An order can contain at most {max} different items")
            List<@Valid @NotNull LineRequest> items,

            @NotNull(message = "Choose a payment method")
            PaymentMethod paymentMethod,

            @Size(max = 300, message = "Note must be at most {max} characters")
            String note) {}

    public record UpdateStatusRequest(@NotNull(message = "status is required") OrderStatus status) {}

    public record RatingRequest(
            @NotNull(message = "Choose a rating")
            @Min(value = 1, message = "Rating must be at least 1")
            @Max(value = 5, message = "Rating must be at most 5")
            Integer rating,

            @Size(max = 500, message = "Feedback must be at most {max} characters")
            String feedback) {}

    public record UpdateVisibilityRequest(@NotNull(message = "customerVisible is required") Boolean customerVisible) {}

    public record SelectedOptionDto(Long menuOptionId, String name, BigDecimal additionalPrice) {
        static SelectedOptionDto from(OrderLineSelectedOption option) {
            return new SelectedOptionDto(option.getMenuOptionId(), option.getName(), option.getAdditionalPrice());
        }
    }

    public record LineDto(Long menuItemId, String name, BigDecimal unitPrice, int quantity, BigDecimal lineTotal,
            String note, List<SelectedOptionDto> selectedOptions) {

        static LineDto from(OrderLine l) {
            return new LineDto(l.getMenuItemId(), l.getName(), l.getUnitPrice(), l.getQuantity(), l.getLineTotal(),
                    l.getNote(), l.getSelectedOptions().stream().map(SelectedOptionDto::from).toList());
        }
    }

    public record OrderDto(
            Long id,
            Long customerId,
            String customerUsername,
            String customerName,
            OrderStatus status,
            PaymentStatus paymentStatus,
            PaymentMethod paymentMethod,
            String note,
            BigDecimal total,
            Instant paymentRequestedAt,
            Instant paidAt,
            Instant createdAt,
            Instant updatedAt,
            boolean customerVisible,
            Integer customerRating,
            String customerFeedback,
            List<LineDto> lines) {

        public static OrderDto from(FoodOrder o) {
            return new OrderDto(o.getId(), o.getCustomerId(), o.getCustomerUsername(), o.getCustomerName(),
                    o.getStatus(), o.getPaymentStatus(), o.getPaymentMethod(), o.getNote(), o.getTotal(), o.getPaymentRequestedAt(),
                    o.getPaidAt(), o.getCreatedAt(), o.getUpdatedAt(), o.isCustomerVisible(), o.getCustomerRating(),
                    o.getCustomerFeedback(),
                    o.getLines().stream().map(LineDto::from).toList());
        }
    }
}
