package com.example.qrlogin.order;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;

/** Immutable order-time copy of one selected menu option. */
@Entity
@Table(name = "order_line_selected_options")
public class OrderLineSelectedOption {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_line_id", nullable = false)
    private OrderLine orderLine;

    /** Deliberately not a foreign key; options can be edited or deleted later. */
    @Column(nullable = false)
    private Long menuOptionId;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal additionalPrice;

    void setOrderLine(OrderLine orderLine) { this.orderLine = orderLine; }
    public Long getId() { return id; }
    public Long getMenuOptionId() { return menuOptionId; }
    public void setMenuOptionId(Long menuOptionId) { this.menuOptionId = menuOptionId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public BigDecimal getAdditionalPrice() { return additionalPrice; }
    public void setAdditionalPrice(BigDecimal additionalPrice) { this.additionalPrice = additionalPrice; }
}
