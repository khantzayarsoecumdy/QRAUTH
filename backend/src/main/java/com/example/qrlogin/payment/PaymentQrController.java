package com.example.qrlogin.payment;

import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api")
public class PaymentQrController {

    private final PaymentQrService service;

    public PaymentQrController(PaymentQrService service) {
        this.service = service;
    }

    @GetMapping("/payment/qr")
    public PaymentQrDto get() {
        return service.get();
    }

    @PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERMISSION_PAYMENTS')")
    @PostMapping(value = "/admin/payment/qr", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public PaymentQrDto update(@RequestPart("image") MultipartFile image) {
        return service.update(image);
    }
}
