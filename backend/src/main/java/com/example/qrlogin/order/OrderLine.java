package com.example.qrlogin.order;

import com.example.qrlogin.menu.MenuItem;
import jakarta.persistence.Column;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import com.example.qrlogin.menu.ProductOption;

/**
 * One configured item of an order. Product, option, and note details are copied at order time,
 * so later menu edits or deletions do not change what the customer ordered and paid.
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

    @Column(length = 300)
    private String note;

    @OneToMany(mappedBy = "orderLine", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    private List<OrderLineSelectedOption> selectedOptions = new ArrayList<>();

    public static OrderLine of(MenuItem item, int quantity, Instant priceAt, List<ProductOption> selectedOptions, String note) {
        OrderLine line = new OrderLine();
        line.menuItemId = item.getId();
        line.name = item.getName();
        line.unitPrice = item.getFinalPrice(priceAt).setScale(2, java.math.RoundingMode.HALF_UP);
        for (ProductOption option : selectedOptions) {
            OrderLineSelectedOption snapshot = new OrderLineSelectedOption();
            snapshot.setOrderLine(line);
            snapshot.setMenuOptionId(option.getId());
            snapshot.setName(option.getName());
            snapshot.setAdditionalPrice(option.getAdditionalPrice());
            line.selectedOptions.add(snapshot);
            line.unitPrice = line.unitPrice.add(option.getAdditionalPrice());
        }
        line.note = note == null || note.isBlank() ? null : note.trim();
        line.quantity = quantity;
        line.lineTotal = line.unitPrice.multiply(BigDecimal.valueOf(quantity));
        return line;
    }

    void setOrder(FoodOrder order) { this.order = order; }

    public Long getId() { return id; }
    public Long getMenuItemId() { return menuItemId; }
    public String getName() { return name; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public int getQuantity() { return quantity; }
    public BigDecimal getLineTotal() { return lineTotal; }
    public String getNote() { return note; }
    public List<OrderLineSelectedOption> getSelectedOptions() { return selectedOptions; }
}
