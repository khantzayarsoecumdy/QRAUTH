package com.example.qrlogin.order;

import com.example.qrlogin.menu.MenuItem;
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

/**
 * One item of an order. Name and price are copied from the menu at order time, so later
 * menu edits or deletions do not change what the customer ordered and paid.
 */
@Entity
@Table(name = "order_lines")
public class OrderLine {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private FoodOrder order;

    /** Not a foreign key: the menu item may be deleted later. */
    @Column(nullable = false)
    private Long menuItemId;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal unitPrice;

    @Column(nullable = false)
    private int quantity;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal lineTotal;

    public static OrderLine of(MenuItem item, int quantity) {
        OrderLine line = new OrderLine();
        line.menuItemId = item.getId();
        line.name = item.getName();
        line.unitPrice = item.getPrice();
        line.quantity = quantity;
        line.lineTotal = item.getPrice().multiply(BigDecimal.valueOf(quantity));
        return line;
    }

    void setOrder(FoodOrder order) { this.order = order; }

    public Long getId() { return id; }
    public Long getMenuItemId() { return menuItemId; }
    public String getName() { return name; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public int getQuantity() { return quantity; }
    public BigDecimal getLineTotal() { return lineTotal; }
}
