package com.example.qrlogin.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.example.qrlogin.common.ApiException;
import com.example.qrlogin.menu.MenuDtos.CategoryRequest;
import com.example.qrlogin.menu.MenuDtos.ItemRequest;
import com.example.qrlogin.menu.MenuDtos.OptionGroupDto;
import com.example.qrlogin.menu.MenuDtos.OptionGroupRequest;
import com.example.qrlogin.menu.MenuDtos.OptionRequest;
import com.example.qrlogin.menu.MenuService;
import com.example.qrlogin.menu.OptionSelectionType;
import com.example.qrlogin.user.AppUser;
import com.example.qrlogin.user.AppUserRepository;
import com.example.qrlogin.user.Role;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK, properties = {
        "spring.datasource.url=jdbc:h2:mem:modifier-persistence-test;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "app.menu.seed-sample=false"
})
class ProductCustomizationPersistenceTest {

    @Autowired MenuService menu;
    @Autowired OrderService orders;
    @Autowired AppUserRepository users;

    @Test
    void enforcesMixedSelectionRulesAndSnapshotsConfiguredPrices() {
        long categoryId = menu.createCategory(new CategoryRequest("Modifiers", 0)).id();
        var created = menu.createItem(new ItemRequest(categoryId, "Test burger", null, new BigDecimal("5000"),
                0, null, null, null, true, List.of(
                        group("Flavor", OptionSelectionType.SINGLE, true, 1, 1, 0,
                                option("Original", 0, 0), option("Spicy", 0, 1)),
                        group("Toppings", OptionSelectionType.MULTIPLE, false, 0, 2, 1,
                                option("Egg", 1400, 0), option("Cheese", 1800, 1), option("Bacon", 2000, 2)),
                        group("Preparation", OptionSelectionType.SINGLE, true, 1, 1, 2,
                                option("Normal", 0, 0), option("Crispy", 0, 1)))), null);
        List<OptionGroupDto> groups = created.optionGroups();
        long original = optionId(groups, "Flavor", "Original");
        long spicy = optionId(groups, "Flavor", "Spicy");
        long egg = optionId(groups, "Toppings", "Egg");
        long cheese = optionId(groups, "Toppings", "Cheese");
        long bacon = optionId(groups, "Toppings", "Bacon");
        long normal = optionId(groups, "Preparation", "Normal");

        AppUser customer = new AppUser();
        customer.setUsername("modifier.customer");
        customer.setFullName("Modifier Customer");
        customer.setRole(Role.USER);
        customer = users.save(customer);
        Long customerId = customer.getId();
        long itemId = created.id();

        assertThatThrownBy(() -> orders.place(customerId, new OrderDtos.PlaceOrderRequest(
                List.of(new OrderDtos.LineRequest(itemId, 1, List.of(), null)), PaymentMethod.KPAY, null)))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThatThrownBy(() -> orders.place(customerId, new OrderDtos.PlaceOrderRequest(
                List.of(new OrderDtos.LineRequest(itemId, 1, List.of(original, egg, cheese, bacon, normal), null)),
                PaymentMethod.KPAY, null)))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);

        var order = orders.place(customerId, new OrderDtos.PlaceOrderRequest(List.of(
                new OrderDtos.LineRequest(itemId, 2, List.of(original, egg, normal), "no salt"),
                new OrderDtos.LineRequest(itemId, 1, List.of(spicy, cheese, bacon, normal), null)), PaymentMethod.KPAY, null));
        assertThat(order.lines()).hasSize(2);
        assertThat(order.total()).isEqualByComparingTo("21600.00");
        assertThat(order.lines().get(0).unitPrice()).isEqualByComparingTo("6400.00");
        assertThat(order.lines().get(0).note()).isEqualTo("no salt");

        List<OptionGroupRequest> changedGroups = groups.stream().map(group -> new OptionGroupRequest(group.id(), group.name(),
                group.selectionType(), group.required(), group.minSelections(), group.maxSelections(), group.displayOrder(),
                group.active(), group.options().stream().map(option -> new OptionRequest(option.id(), option.name(),
                        option.name().equals("Cheese") ? new BigDecimal("99000") : option.additionalPrice(),
                        option.available(), option.defaultSelected(), option.displayOrder())).toList())).toList();
        menu.updateItem(itemId, new ItemRequest(categoryId, "Test burger", null, new BigDecimal("5000"),
                0, null, null, null, true, changedGroups), null);

        var savedOrder = orders.listForCustomer(customerId).getFirst();
        assertThat(savedOrder.lines().get(1).unitPrice()).isEqualByComparingTo("8800.00");
        assertThat(savedOrder.lines().get(1).selectedOptions())
                .anySatisfy(option -> {
                    assertThat(option.name()).isEqualTo("Cheese");
                    assertThat(option.additionalPrice()).isEqualByComparingTo("1800.00");
                });
    }

    private static OptionGroupRequest group(String name, OptionSelectionType type, boolean required,
            int min, int max, int order, OptionRequest... options) {
        return new OptionGroupRequest(null, name, type, required, min, max, order, true, List.of(options));
    }

    private static OptionRequest option(String name, int price, int order) {
        return new OptionRequest(null, name, BigDecimal.valueOf(price), true, false, order);
    }

    private static long optionId(List<OptionGroupDto> groups, String groupName, String optionName) {
        return groups.stream().filter(group -> group.name().equals(groupName)).findFirst().orElseThrow()
                .options().stream().filter(option -> option.name().equals(optionName)).findFirst().orElseThrow().id();
    }
}
