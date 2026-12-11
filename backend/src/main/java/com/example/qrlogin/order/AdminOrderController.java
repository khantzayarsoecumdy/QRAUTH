package com.example.qrlogin.order;

import com.example.qrlogin.order.OrderDtos.OrderDto;
import com.example.qrlogin.order.OrderDtos.UpdateStatusRequest;
import com.example.qrlogin.order.OrderDtos.UpdateVisibilityRequest;
import com.example.qrlogin.common.ApiException;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Active order handling and separately permissioned order history. */
@RestController
@RequestMapping("/api/admin/orders")
public class AdminOrderController {

    private final OrderService service;

    public AdminOrderController(OrderService service) {
        this.service = service;
    }

    /** Active orders, newest first; optionally filtered by an active status. */
    @PreAuthorize("hasRole('SUPER_ADMIN') or hasAnyAuthority('PERMISSION_ORDERS', 'PERMISSION_PAYMENTS')")
    @GetMapping
    public List<OrderDto> list(@RequestParam(required = false) OrderStatus status) {
        return service.listActive(status);
    }

    @PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERMISSION_ORDER_HISTORY')")
    @GetMapping("/history")
    public List<OrderDto> history(@RequestParam(required = false) OrderStatus status) {
        return service.listHistory(status);
    }

    @PreAuthorize("hasRole('SUPER_ADMIN') or hasAnyAuthority('PERMISSION_ORDERS', 'PERMISSION_PAYMENTS', 'PERMISSION_ORDER_HISTORY')")
    @GetMapping("/{id}")
    public OrderDto get(@PathVariable Long id, Authentication authentication) {
        OrderDto order = service.get(id);
        boolean superAdmin = authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_SUPER_ADMIN"));
        List<String> permissions = order.status().isFinal()
                ? List.of("PERMISSION_ORDER_HISTORY")
                : List.of("PERMISSION_ORDERS", "PERMISSION_PAYMENTS");
        if (!superAdmin && authentication.getAuthorities().stream()
                .map(authority -> authority.getAuthority())
                .noneMatch(permissions::contains)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You do not have permission to view this order");
        }
        return order;
    }

    @PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERMISSION_ORDERS')")
    @PatchMapping("/{id}/status")
    public OrderDto updateStatus(@PathVariable Long id, @Valid @RequestBody UpdateStatusRequest request) {
        return service.updateStatus(id, request.status());
    }

    @PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERMISSION_ORDER_VISIBILITY')")
    @PatchMapping("/{id}/visibility")
    public OrderDto updateVisibility(
            @PathVariable Long id,
            @Valid @RequestBody UpdateVisibilityRequest request) {
        return service.setCustomerVisible(id, request.customerVisible());
    }

    @PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERMISSION_DELETE_HISTORY')")
    @DeleteMapping("/history/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteHistory(@PathVariable Long id) {
        service.deleteHistory(id);
    }

    @PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERMISSION_PAYMENTS')")
    @PostMapping("/{id}/payment/paid")
    public OrderDto markPaid(@PathVariable Long id) {
        return service.markPaid(id);
    }
}
