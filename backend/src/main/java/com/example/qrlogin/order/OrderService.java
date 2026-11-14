package com.example.qrlogin.order;

import com.example.qrlogin.common.ApiException;
import com.example.qrlogin.menu.MenuItem;
import com.example.qrlogin.menu.MenuItemRepository;
import com.example.qrlogin.order.OrderDtos.LineRequest;
import com.example.qrlogin.order.OrderDtos.OrderDto;
import com.example.qrlogin.order.OrderDtos.PlaceOrderRequest;
import com.example.qrlogin.user.AppUser;
import com.example.qrlogin.user.AppUserRepository;
import com.example.qrlogin.user.Role;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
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

        // The same item may appear twice in a request: add the quantities up.
        Map<Long, Integer> quantities = new LinkedHashMap<>();
        for (LineRequest line : request.items()) {
            quantities.merge(line.menuItemId(), line.quantity(), Integer::sum);
        }
        Map<Long, MenuItem> found = menuItems.findAllById(quantities.keySet()).stream()
                .collect(Collectors.toMap(MenuItem::getId, Function.identity()));

        FoodOrder order = new FoodOrder();
        order.setCustomerId(customer.getId());
        order.setCustomerUsername(customer.getUsername());
        order.setCustomerName(customer.getFullName());
        order.setNote(request.note() == null || request.note().isBlank() ? null : request.note().trim());

        quantities.forEach((menuItemId, quantity) -> {
            MenuItem item = found.get(menuItemId);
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
            order.addLine(OrderLine.of(item, quantity));
        });

        return OrderDto.from(orders.save(order));
    }

    @Transactional(readOnly = true)
    public List<OrderDto> listForCustomer(Long customerId) {
        return orders.findAllByCustomerIdOrderByIdDesc(customerId).stream().map(OrderDto::from).toList();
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
        order.changeStatus(OrderStatus.CANCELLED);
        return OrderDto.from(order);
    }

    @Transactional(readOnly = true)
    public List<OrderDto> listAll(OrderStatus status) {
        List<FoodOrder> list = status == null
                ? orders.findAllByOrderByIdDesc()
                : orders.findAllByStatusOrderByIdDesc(status);
        return list.stream().map(OrderDto::from).toList();
    }

    @Transactional
    public OrderDto updateStatus(Long orderId, OrderStatus next) {
        FoodOrder order = orders.findByIdForUpdate(orderId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Order not found"));
        if (!order.getStatus().canMoveTo(next)) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Order #" + order.getId() + " is " + label(order.getStatus()) + " and cannot be changed to "
                            + label(next) + ". Refresh to see its latest status.");
        }
        order.changeStatus(next);
        return OrderDto.from(order);
    }

    private static String label(OrderStatus status) {
        return status.name().toLowerCase();
    }
}
