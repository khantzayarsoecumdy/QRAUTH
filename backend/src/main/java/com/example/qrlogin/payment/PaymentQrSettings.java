package com.example.qrlogin.payment;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "payment_qr_settings")
public class PaymentQrSettings {

    @Id
    private Long id = 1L;

    @Column(length = 500)
    private String imageUrl;

    public Long getId() { return id; }

    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
}
