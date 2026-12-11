package com.example.qrlogin.order;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@Entity
@Table(name = "food_orders", indexes = {
        @Index(name = "idx_food_orders_customer", columnList = "customer_id"),
        @Index(name = "idx_food_orders_paid_status", columnList = "payment_status, paid_at")
})
public class FoodOrder {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /**
     * The ordering user's id. Deliberately not a foreign key, and the name is copied, so the
     * order history survives when the admin deletes the account.
     */
    @Column(name = "customer_id", nullable = false)
    private Long customerId;

    @Column(nullable = false, length = 50)
    private String customerUsername;

    @Column(nullable = false, length = 100)
    private String customerName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private OrderStatus status = OrderStatus.PENDING;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32, columnDefinition = "varchar(32) default 'UNPAID'")
    private PaymentStatus paymentStatus = PaymentStatus.UNPAID;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20, columnDefinition = "varchar(20) default 'KPAY'")
    private PaymentMethod paymentMethod = PaymentMethod.KPAY;

    @Column(length = 300)
    private String note;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal total = BigDecimal.ZERO;

    private Instant paymentRequestedAt;

    private Instant paidAt;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id")
    private List<OrderLine> lines = new ArrayList<>();

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @Column(nullable = false)
    private boolean customerVisible;

    @Column
    private Integer customerRating;

    @Column(length = 500)
    private String customerFeedback;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) {
            createdAt = now;
        }
        updatedAt = now;
    }

    public void addLine(OrderLine line) {
        line.setOrder(this);
        lines.add(line);
        total = total.add(line.getLineTotal());
    }

    public void changeStatus(OrderStatus next) {
        status = next;
        if (next == OrderStatus.CANCELLED && paymentMethod == PaymentMethod.CASH
                && paymentStatus == PaymentStatus.AWAITING_CONFIRMATION) {
            paymentStatus = PaymentStatus.UNPAID;
            paymentRequestedAt = null;
        }
        if (next == OrderStatus.COMPLETED) {
            customerVisible = false;
        }
        updatedAt = Instant.now();
    }

    public void setCustomerVisible(boolean customerVisible) {
        this.customerVisible = customerVisible;
        updatedAt = Instant.now();
    }

    public void recordCustomerRating(int rating, String feedback) {
        customerRating = rating;
        customerFeedback = feedback == null || feedback.isBlank() ? null : feedback.trim();
        updatedAt = Instant.now();
    }

    public void confirmPickup() {
        changeStatus(OrderStatus.COMPLETED);
    }

    public void requestPaymentConfirmation() {
        paymentRequestedAt = Instant.now();
        paymentStatus = PaymentStatus.AWAITING_CONFIRMATION;
        updatedAt = paymentRequestedAt;
    }

    public void markPaid() {
        paidAt = Instant.now();
        paymentStatus = PaymentStatus.PAID;
        updatedAt = paidAt;
    }

    public Long getId() { return id; }

    public Long getCustomerId() { return customerId; }
    public void setCustomerId(Long customerId) { this.customerId = customerId; }

    public String getCustomerUsername() { return customerUsername; }
    public void setCustomerUsername(String customerUsername) { this.customerUsername = customerUsername; }

    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }

    public OrderStatus getStatus() { return status; }

    public PaymentStatus getPaymentStatus() { return paymentStatus; }

    public PaymentMethod getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(PaymentMethod paymentMethod) { this.paymentMethod = paymentMethod; }

    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }

    public BigDecimal getTotal() { return total; }

    public Instant getPaymentRequestedAt() { return paymentRequestedAt; }

    public Instant getPaidAt() { return paidAt; }

    public List<OrderLine> getLines() { return Collections.unmodifiableList(lines); }

    public Instant getCreatedAt() { return createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }

    public boolean isCustomerVisible() { return customerVisible; }

    public Integer getCustomerRating() { return customerRating; }

    public String getCustomerFeedback() { return customerFeedback; }
}
