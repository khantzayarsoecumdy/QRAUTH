package com.example.qrlogin.order;

import com.example.qrlogin.order.OrderDtos.OrderDto;
import com.example.qrlogin.order.OrderDtos.UpdateStatusRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Order handling for staff. All endpoints require ROLE_SUPER_ADMIN (see SecurityConfig: /api/admin/**). */
@RestController
@RequestMapping("/api/admin/orders")
public class AdminOrderController {

    private final OrderService service;

    public AdminOrderController(OrderService service) {
        this.service = service;
    }

    /** All orders, newest first; optionally only those with the given status. */
    @GetMapping
    public List<OrderDto> list(@RequestParam(required = false) OrderStatus status) {
        return service.listAll(status);
    }

    @PatchMapping("/{id}/status")
    public OrderDto updateStatus(@PathVariable Long id, @Valid @RequestBody UpdateStatusRequest request) {
        return service.updateStatus(id, request.status());
    }
}
