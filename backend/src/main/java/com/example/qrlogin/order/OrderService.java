package com.example.qrlogin.order;

import com.example.qrlogin.common.ApiException;
import com.example.qrlogin.menu.MenuItem;
import com.example.qrlogin.menu.MenuItemRepository;
import com.example.qrlogin.menu.OptionSelectionType;
import com.example.qrlogin.menu.ProductOption;
import com.example.qrlogin.menu.ProductOptionGroup;
import com.example.qrlogin.order.OrderDtos.LineRequest;
import com.example.qrlogin.order.OrderDtos.OrderDto;
import com.example.qrlogin.order.OrderDtos.PlaceOrderRequest;
import com.example.qrlogin.user.AppUser;
import com.example.qrlogin.user.AppUserRepository;
import com.example.qrlogin.user.Role;
import java.util.LinkedHashMap;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.Set;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderService {

    public static final int MAX_QUANTITY = 50;

    private final FoodOrderRepository orders;
    private final MenuItemRepository menuItems;
    private final AppUserRepository users;

    public OrderService(FoodOrderRepository orders, MenuItemRepository menuItems, AppUserRepository users) {
        this.orders = orders;
        this.menuItems = menuItems;
        this.users = users;
    }

    /** Places an order for a QR (USER) account. Prices always come from the menu, never from the client. */
    @Transactional
    public OrderDto place(Long customerId, PlaceOrderRequest request) {
        AppUser customer = users.findById(customerId)
                .filter(u -> u.getRole() == Role.USER)
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "Only customer accounts can place orders"));

        Map<LineKey, Integer> quantities = new LinkedHashMap<>();
        for (LineRequest line : request.items()) {
            List<Long> selected = line.selectedOptionIds() == null ? List.of()
                    : line.selectedOptionIds().stream().sorted().toList();
            if (new HashSet<>(selected).size() != selected.size()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "An option cannot be selected more than once");
            }
            String note = line.note() == null || line.note().isBlank() ? null : line.note().trim();
            quantities.merge(new LineKey(line.menuItemId(), selected, note), line.quantity(), Integer::sum);
        }
        Set<Long> itemIds = quantities.keySet().stream().map(LineKey::menuItemId).collect(java.util.stream.Collectors.toSet());
        Map<Long, MenuItem> found = menuItems.findAllById(itemIds).stream()
                .collect(Collectors.toMap(MenuItem::getId, Function.identity()));

        FoodOrder order = new FoodOrder();
        order.setCustomerId(customer.getId());
        order.setCustomerUsername(customer.getUsername());
        order.setCustomerName(customer.getFullName());
        order.setNote(request.note() == null || request.note().isBlank() ? null : request.note().trim());
        order.setPaymentMethod(request.paymentMethod());
        if (request.paymentMethod() == PaymentMethod.CASH) {
            order.requestPaymentConfirmation();
        }
        Instant priceAt = Instant.now();

        quantities.forEach((key, quantity) -> {
            MenuItem item = found.get(key.menuItemId());
            if (item == null) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "An item in your cart is no longer on the menu. The menu has been refreshed.");
            }
            if (!item.isAvailable()) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "Sorry, " + item.getName() + " is sold out. Remove it from your cart to continue.");
            }
            if (quantity > MAX_QUANTITY) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "You can order at most " + MAX_QUANTITY + " of " + item.getName());
            }
            List<ProductOption> selectedOptions = validateOptions(item, key.selectedOptionIds());
            order.addLine(OrderLine.of(item, quantity, priceAt, selectedOptions, key.note()));
        });

        return OrderDto.from(orders.save(order));
    }

    private List<ProductOption> validateOptions(MenuItem item, List<Long> selectedOptionIds) {
        Map<Long, ProductOption> selectedById = new LinkedHashMap<>();
        Set<Long> allowedOptionIds = new HashSet<>();
        for (ProductOptionGroup group : item.getOptionGroups()) {
            if (!group.isActive()) continue;
            List<ProductOption> activeOptions = group.getOptions().stream().filter(ProductOption::isAvailable).toList();
            activeOptions.forEach(option -> allowedOptionIds.add(option.getId()));
            List<ProductOption> inGroup = activeOptions.stream()
                    .filter(option -> selectedOptionIds.contains(option.getId())).toList();
            int count = inGroup.size();
            if (count < group.getMinSelections()
                    || (group.getMaxSelections() != null && count > group.getMaxSelections())
                    || (group.getSelectionType() == OptionSelectionType.SINGLE && count > 1)) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Choose " + selectionHint(group) + " for " + group.getName() + " on " + item.getName());
            }
            inGroup.forEach(option -> selectedById.put(option.getId(), option));
        }
        if (!allowedOptionIds.containsAll(selectedOptionIds)) {
            throw new ApiException(HttpStatus.CONFLICT, "A selected option is no longer available for " + item.getName());
        }
        List<ProductOption> ordered = new ArrayList<>(selectedById.values());
        ordered.sort(Comparator.comparingInt((ProductOption option) -> option.getGroup().getDisplayOrder())
                .thenComparingInt(ProductOption::getDisplayOrder));
        return ordered;
    }

    private static String selectionHint(ProductOptionGroup group) {
        if (group.getMinSelections() == 1 && group.getMaxSelections() != null
                && group.getMaxSelections() == 1) return "one option";
        if (group.getMinSelections() == 0 && group.getMaxSelections() != null) {
            return "up to " + group.getMaxSelections() + " option(s)";
        }
        return "at least " + group.getMinSelections() + " option(s)";
    }

    private record LineKey(Long menuItemId, List<Long> selectedOptionIds, String note) {}

    @Transactional(readOnly = true)
    public List<OrderDto> listForCustomer(Long customerId) {
        return orders.findVisibleByCustomerId(customerId, OrderStatus.COMPLETED, PaymentStatus.PAID).stream()
                .map(OrderDto::from).toList();
    }

    /** Customers can cancel their own order only before the kitchen starts on it. */
    @Transactional
    public OrderDto cancelByCustomer(Long customerId, Long orderId) {
        FoodOrder order = orders.findByIdForUpdate(orderId)
                .filter(o -> o.getCustomerId().equals(customerId))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Order not found"));
        if (order.getStatus() != OrderStatus.PENDING) {
            throw new ApiException(HttpStatus.CONFLICT, order.getStatus() == OrderStatus.CANCELLED
                    ? "This order is already cancelled"
                    : "This order can no longer be cancelled because the kitchen has already started on it");
        }
        if (order.getPaymentStatus() == PaymentStatus.PAID
                || (order.getPaymentStatus() == PaymentStatus.AWAITING_CONFIRMATION
                && order.getPaymentMethod() == PaymentMethod.KPAY)) {
            throw new ApiException(HttpStatus.CONFLICT, "Payment has been submitted or confirmed; contact the administrator to cancel");
        }
        order.changeStatus(OrderStatus.CANCELLED);
        return OrderDto.from(order);
    }

    /** A customer submits a rating after payment is verified, including for a completed order. */
    @Transactional
    public OrderDto submitRating(Long customerId, Long orderId, int rating, String feedback) {
        FoodOrder order = orders.findByIdForUpdate(orderId)
                .filter(o -> o.getCustomerId().equals(customerId))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Order not found"));
        if (order.getPaymentStatus() != PaymentStatus.PAID || order.getStatus() == OrderStatus.CANCELLED) {
            throw new ApiException(HttpStatus.CONFLICT, "Ratings are available after the administrator verifies payment");
        }
        if (order.getCustomerRating() != null) {
            throw new ApiException(HttpStatus.CONFLICT, "A rating has already been submitted for this order");
        }
        order.recordCustomerRating(rating, feedback);
        return OrderDto.from(order);
    }

    /** A customer confirms pickup for their own ready order. */
    @Transactional
    public OrderDto confirmPickup(Long customerId, Long orderId) {
        FoodOrder order = orders.findByIdForUpdate(orderId)
                .filter(o -> o.getCustomerId().equals(customerId))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Order not found"));
        if (order.getStatus() != OrderStatus.READY) {
            throw new ApiException(HttpStatus.CONFLICT, "Only ready orders can be confirmed as picked up");
        }
        order.confirmPickup();
        return OrderDto.from(order);
    }

    @Transactional
    public OrderDto requestPaymentConfirmation(Long customerId, Long orderId) {
        FoodOrder order = orders.findByIdForUpdate(orderId)
                .filter(o -> o.getCustomerId().equals(customerId))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Order not found"));
        if (order.getStatus() != OrderStatus.PENDING) {
            throw new ApiException(HttpStatus.CONFLICT, "Payment can only be submitted for an open order");
        }
        if (order.getPaymentMethod() != PaymentMethod.KPAY) {
            throw new ApiException(HttpStatus.CONFLICT, "Only KPay orders can submit a payment confirmation");
        }
        if (order.getPaymentStatus() == PaymentStatus.PAID) {
            throw new ApiException(HttpStatus.CONFLICT, "This order is already paid");
        }
        if (order.getPaymentStatus() == PaymentStatus.UNPAID) {
            order.requestPaymentConfirmation();
        }
        return OrderDto.from(order);
    }

    @Transactional(readOnly = true)
    public List<OrderDto> listActive(OrderStatus status) {
        if (status != null && status.isFinal()) {
            return List.of();
        }
        List<FoodOrder> list = status == null
                ? orders.findAllByStatusInOrderByIdDesc(List.of(
                        OrderStatus.PENDING, OrderStatus.PREPARING, OrderStatus.READY))
                : orders.findAllByStatusOrderByIdDesc(status);
        return list.stream().map(OrderDto::from).toList();
    }

    @Transactional(readOnly = true)
    public List<OrderDto> listHistory(OrderStatus status) {
        if (status != null && !status.isFinal()) {
            return List.of();
        }
        List<FoodOrder> list = status == null
                ? orders.findAllByStatusInOrderByIdDesc(List.of(OrderStatus.COMPLETED, OrderStatus.CANCELLED))
                : orders.findAllByStatusOrderByIdDesc(status);
        return list.stream().map(OrderDto::from).toList();
    }

    @Transactional(readOnly = true)
    public OrderDto get(Long orderId) {
        return orders.findById(orderId).map(OrderDto::from)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Order not found"));
    }

    @Transactional
    public OrderDto setCustomerVisible(Long orderId, boolean visible) {
        FoodOrder order = orders.findByIdForUpdate(orderId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Order not found"));
        if (order.getStatus() != OrderStatus.COMPLETED) {
            throw new ApiException(HttpStatus.CONFLICT, "Only completed orders can be shown to customers");
        }
        order.setCustomerVisible(visible);
        return OrderDto.from(order);
    }

    @Transactional
    public void deleteHistory(Long orderId) {
        FoodOrder order = orders.findByIdForUpdate(orderId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Order not found"));
        if (!order.getStatus().isFinal()) {
            throw new ApiException(HttpStatus.CONFLICT, "Only completed or cancelled orders can be deleted from history");
        }
        orders.delete(order);
    }

    @Transactional
    public OrderDto updateStatus(Long orderId, OrderStatus next) {
        FoodOrder order = orders.findByIdForUpdate(orderId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Order not found"));
        if (next == OrderStatus.PREPARING && order.getPaymentStatus() != PaymentStatus.PAID) {
            throw new ApiException(HttpStatus.CONFLICT, "Mark the order paid before starting preparation");
        }
        if (next == OrderStatus.CANCELLED && order.getPaymentStatus() == PaymentStatus.PAID) {
            throw new ApiException(HttpStatus.CONFLICT, "Paid orders cannot be cancelled without processing a refund");
        }
        if (!order.getStatus().canMoveTo(next)) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Order #" + order.getId() + " is " + label(order.getStatus()) + " and cannot be changed to "
                            + label(next) + ". Refresh to see its latest status.");
        }
        order.changeStatus(next);
        return OrderDto.from(order);
    }

    @Transactional
    public OrderDto markPaid(Long orderId) {
        FoodOrder order = orders.findByIdForUpdate(orderId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Order not found"));
        if (order.getPaymentStatus() == PaymentStatus.PAID) {
            return OrderDto.from(order);
        }
        if (order.getStatus().isFinal()) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Cancelled or completed orders cannot be marked paid");
        }
        order.markPaid();
        return OrderDto.from(order);
    }

    private static String label(OrderStatus status) {
        return status.name().toLowerCase();
    }
}
