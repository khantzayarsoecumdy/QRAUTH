package com.example.qrlogin.order;

import com.example.qrlogin.order.OrderDtos.OrderDto;
import com.example.qrlogin.order.OrderDtos.PlaceOrderRequest;
import com.example.qrlogin.order.OrderDtos.RatingRequest;
import com.example.qrlogin.security.JwtService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The signed-in customer's own orders. */
@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService service;

    public OrderController(OrderService service) {
        this.service = service;
    }

    @GetMapping
    public List<OrderDto> mine(@AuthenticationPrincipal Jwt jwt) {
        return service.listForCustomer(JwtService.userId(jwt));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OrderDto place(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody PlaceOrderRequest request) {
        return service.place(JwtService.userId(jwt), request);
    }

    @PostMapping("/{id}/cancel")
    public OrderDto cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return service.cancelByCustomer(JwtService.userId(jwt), id);
    }

    @PostMapping("/{id}/payment/finished")
    public OrderDto paymentFinished(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return service.requestPaymentConfirmation(JwtService.userId(jwt), id);
    }

    @PostMapping("/{id}/pickup")
    public OrderDto confirmPickup(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return service.confirmPickup(JwtService.userId(jwt), id);
    }

    @PostMapping("/{id}/rating")
    public OrderDto rate(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id,
            @Valid @RequestBody RatingRequest request) {
        return service.submitRating(JwtService.userId(jwt), id, request.rating(), request.feedback());
    }
}
