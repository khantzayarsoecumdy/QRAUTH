package com.example.qrlogin.menu;

import com.example.qrlogin.order.FoodOrderRepository;
import java.math.BigDecimal;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Adds a small sample menu on a fresh database (no categories and no orders yet) so the
 * ordering flow can be tried right away. Turn off with MENU_SEED_SAMPLE=false.
 */
@Component
public class SampleMenuInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SampleMenuInitializer.class);

    private final MenuCategoryRepository categories;
    private final MenuItemRepository items;
    private final FoodOrderRepository orders;
    private final boolean enabled;

    public SampleMenuInitializer(MenuCategoryRepository categories, MenuItemRepository items,
                                 FoodOrderRepository orders,
                                 @Value("${app.menu.seed-sample:true}") boolean enabled) {
        this.categories = categories;
        this.items = items;
        this.orders = orders;
        this.enabled = enabled;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!enabled || categories.count() > 0 || orders.count() > 0) {
            return;
        }
        MenuCategory mains = category("Mains", 0);
        item(mains, "Chicken fried rice", "Wok-fried jasmine rice with chicken, egg and spring onion.", "4.50");
        item(mains, "Beef noodle soup", "Slow-cooked beef broth with rice noodles and fresh herbs.", "5.00");
        item(mains, "Vegetable curry", "Mild coconut curry with seasonal vegetables, served with rice.", "4.00");

        MenuCategory snacks = category("Snacks", 1);
        item(snacks, "Spring rolls", "Four crispy vegetable rolls with sweet chili sauce.", "2.50");
        item(snacks, "French fries", "Golden fries with a pinch of sea salt.", "2.00");

        MenuCategory drinks = category("Drinks", 2);
        item(drinks, "Iced lemon tea", "Freshly brewed black tea with lemon.", "1.50");
        item(drinks, "Fresh orange juice", "Squeezed to order.", "2.50");
        item(drinks, "Bottled water", null, "0.80");

        MenuCategory desserts = category("Desserts", 3);
        item(desserts, "Mango sticky rice", "Sweet coconut sticky rice with ripe mango.", "3.00");

        log.info("Added a sample menu. Edit it on the admin Menu page, or set MENU_SEED_SAMPLE=false to skip this.");
    }

    private MenuCategory category(String name, int sortOrder) {
        MenuCategory c = new MenuCategory();
        c.setName(name);
        c.setSortOrder(sortOrder);
        return categories.save(c);
    }

    private void item(MenuCategory category, String name, String description, String price) {
        MenuItem i = new MenuItem();
        i.setCategory(category);
        i.setName(name);
        i.setDescription(description);
        i.setPrice(new BigDecimal(price));
        i.setAvailable(true);
        items.save(i);
    }
}
