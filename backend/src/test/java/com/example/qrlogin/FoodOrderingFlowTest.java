package com.example.qrlogin;

import static org.assertj.core.api.Assertions.assertThat;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.client.j2se.BufferedImageLuminanceSource;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "spring.datasource.url=jdbc:h2:mem:food-ordering-test;DB_CLOSE_DELAY=-1",
                "spring.jpa.hibernate.ddl-auto=create-drop",
                "app.menu.image-dir=target/test-uploads"
        })
class FoodOrderingFlowTest {

    record Resp(int status, Object body) {

        @SuppressWarnings("unchecked")
        Map<String, Object> map() {
            return (Map<String, Object>) body;
        }

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> list() {
            return (List<Map<String, Object>>) body;
        }
    }

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Value("${local.server.port}")
    int port;

    RestClient client;

    @BeforeEach
    void setUp() {
        client = RestClient.builder().baseUrl("http://127.0.0.1:" + port).build();
    }

    @Test
    void customerOrdersFoodAndKitchenFulfilsIt() throws Exception {
        String admin = (String) call(HttpMethod.POST, "/api/auth/login", null,
                Map.of("username", "superadmin", "password", "Admin@123")).map().get("token");

        // A fresh database gets the sample menu
        assertThat(call(HttpMethod.GET, "/api/menu", admin, null).list()).isNotEmpty();

        // Admin builds a menu section
        Resp category = call(HttpMethod.POST, "/api/admin/menu/categories", admin, Map.of("name", "Test specials"));
        assertThat(category.status()).isEqualTo(201);
        long categoryId = id(category);
        assertThat(call(HttpMethod.POST, "/api/admin/menu/categories", admin,
                Map.of("name", "TEST SPECIALS")).status()).isEqualTo(409);

        byte[] foodImage = pngImage();
        LocalDateTime discountStart = LocalDateTime.now(ZoneId.of("Asia/Yangon")).minusMinutes(1).withSecond(0).withNano(0);
        LocalDateTime discountEnd = discountStart.plusHours(1);
        Resp burgerCreated = callMultipart(HttpMethod.POST, "/api/admin/menu/items", admin,
                Map.of("categoryId", categoryId, "name", "Test burger", "price", 3.25, "discountPercent", 20,
                        "discountStartsAt", discountStart.toString(), "discountEndsAt", discountEnd.toString()),
                foodImage);
        long burger = id(burgerCreated);
        assertThat(burgerCreated.map()).containsEntry("discountPercent", 20);
        assertThat(money(burgerCreated.map().get("finalPrice"))).isEqualByComparingTo("2.60");
        String imageUrl = (String) burgerCreated.map().get("imageUrl");
        assertThat(imageUrl).startsWith("/api/menu/images/");
        assertThat(callMultipart(HttpMethod.POST, "/api/admin/menu/items", admin,
                Map.of("categoryId", categoryId, "name", "Bad image", "price", 1), new byte[] {1, 2, 3}).status())
                .isEqualTo(400);
        long soda = id(call(HttpMethod.POST, "/api/admin/menu/items", admin,
                Map.of("categoryId", categoryId, "name", "Test soda", "price", 1.1, "available", false)));
        long expiredItem = id(call(HttpMethod.POST, "/api/admin/menu/items", admin,
                Map.of("categoryId", categoryId, "name", "Expired special", "price", 7,
                        "discountPercent", 50,
                        "discountStartsAt", discountStart.minusHours(2).toString(),
                        "discountEndsAt", discountStart.minusHours(1).toString())));
        Resp menuWithExpired = call(HttpMethod.GET, "/api/menu", admin, null);
        @SuppressWarnings("unchecked")
        Map<String, Object> expiredItemDto = menuWithExpired.list().stream()
                .flatMap(c -> ((List<Map<String, Object>>) c.get("items")).stream())
                .filter(i -> ((Number) i.get("id")).longValue() == expiredItem)
                .findFirst().orElseThrow();
        assertThat(expiredItemDto).containsEntry("discountActive", false);
        assertThat(money(expiredItemDto.get("finalPrice"))).isEqualByComparingTo("7.00");
        assertThat(call(HttpMethod.POST, "/api/admin/menu/items", admin,
                Map.of("categoryId", categoryId, "name", "Bad", "price", -1)).status()).isEqualTo(400);
        assertThat(call(HttpMethod.POST, "/api/admin/menu/items", admin,
                Map.of("categoryId", categoryId, "name", "Bad", "price", 1, "imageUrl", "javascript:alert(1)")).status())
                .isEqualTo(400);
        assertThat(call(HttpMethod.POST, "/api/admin/menu/items", admin,
                Map.of("categoryId", categoryId, "name", "Bad discount", "price", 1, "discountPercent", 101)).status())
                .isEqualTo(400);

        Resp paymentQr = uploadImage(HttpMethod.POST, "/api/admin/payment/qr", admin, foodImage);
        assertThat(paymentQr.status()).isEqualTo(200);
        assertThat(paymentQr.map().get("imageUrl")).isInstanceOf(String.class);

        // Two customers sign in with their QR codes
        Map<String, Object> aliceAccount = createQrUser(admin, "alice.food", "Alice Food");
        String alice = qrLogin(aliceAccount);
        String bob = qrLogin(createQrUser(admin, "bob.food", "Bob Food"));

        // Customers can read the menu but not change it
        Resp menu = call(HttpMethod.GET, "/api/menu", alice, null);
        assertThat(menu.status()).isEqualTo(200);
        assertThat(menu.list()).anySatisfy(c -> assertThat(c.get("name")).isEqualTo("Test specials"));
        @SuppressWarnings("unchecked")
        Map<String, Object> customerBurger = ((List<Map<String, Object>>) menu.list().stream()
                .filter(c -> "Test specials".equals(c.get("name"))).findFirst().orElseThrow().get("items"))
                .stream().filter(i -> ((Number) i.get("id")).longValue() == burger).findFirst().orElseThrow();
        assertThat(customerBurger.get("imageUrl")).isEqualTo(imageUrl);
        assertThat(customerBurger).containsEntry("discountPercent", 20);
        assertThat(customerBurger).containsEntry("discountActive", true);
        assertThat(money(customerBurger.get("finalPrice"))).isEqualByComparingTo("2.60");
        assertThat(call(HttpMethod.GET, "/api/payment/qr", alice, null).map())
                .containsEntry("imageUrl", paymentQr.map().get("imageUrl"));
        String paymentQrUrl = (String) paymentQr.map().get("imageUrl");
        byte[] servedQr = client.get().uri(paymentQrUrl).header("Authorization", "Bearer " + alice)
                .retrieve().body(byte[].class);
        assertThat(servedQr).startsWith(new byte[] {(byte) 0x89, 'P', 'N', 'G'});
        byte[] servedImage = client.get().uri(imageUrl).header("Authorization", "Bearer " + alice)
                .retrieve().body(byte[].class);
        assertThat(servedImage).startsWith(new byte[] {(byte) 0x89, 'P', 'N', 'G'});
        assertThat(call(HttpMethod.POST, "/api/admin/menu/items", alice,
                Map.of("categoryId", categoryId, "name", "Hack", "price", 0)).status()).isEqualTo(403);
        assertThat(call(HttpMethod.GET, "/api/admin/orders", alice, null).status()).isEqualTo(403);

        // Place an order: duplicate lines are merged, the total comes from the server's prices
        Resp placed = call(HttpMethod.POST, "/api/orders", alice, Map.of(
                "items", List.of(line(burger, 2), line(burger, 1)),
                "paymentMethod", "KPAY",
                "note", "  no onions  "));
        assertThat(placed.status()).isEqualTo(201);
        long orderId = id(placed);
        assertThat(placed.map()).containsEntry("status", "PENDING").containsEntry("note", "no onions")
                .containsEntry("customerUsername", "alice.food");
        assertThat(money(placed.map().get("total"))).isEqualByComparingTo("7.80");
        assertThat(placed.map()).containsEntry("paymentStatus", "UNPAID");
        assertThat(placed.map()).containsEntry("paymentMethod", "KPAY");
        assertThat((List<?>) placed.map().get("lines")).hasSize(1);
        @SuppressWarnings("unchecked")
        Map<String, Object> placedLine = ((List<Map<String, Object>>) placed.map().get("lines")).get(0);
        assertThat(money(placedLine.get("unitPrice"))).isEqualByComparingTo("2.60");

        // Invalid orders
        assertThat(call(HttpMethod.POST, "/api/orders", alice,
                Map.of("items", List.of(line(soda, 1)), "paymentMethod", "KPAY")).status())
                .isEqualTo(409); // sold out
        assertThat(call(HttpMethod.POST, "/api/orders", alice,
                Map.of("items", List.of(line(999_999, 1)), "paymentMethod", "KPAY")).status())
                .isEqualTo(409); // not on the menu
        assertThat(call(HttpMethod.POST, "/api/orders", alice,
                Map.of("items", List.of(), "paymentMethod", "KPAY")).status()).isEqualTo(400);
        assertThat(call(HttpMethod.POST, "/api/orders", alice,
                Map.of("items", List.of(line(burger, 1)))).status()).isEqualTo(400); // payment method required
        assertThat(call(HttpMethod.POST, "/api/orders", alice,
                Map.of("items", List.of(line(burger, 0)), "paymentMethod", "KPAY")).status())
                .isEqualTo(400);
        assertThat(call(HttpMethod.POST, "/api/orders", alice,
                Map.of("items", List.of(line(burger, 30), line(burger, 30)), "paymentMethod", "KPAY")).status()).isEqualTo(400);
        assertThat(call(HttpMethod.POST, "/api/orders", admin,
                Map.of("items", List.of(line(burger, 1)), "paymentMethod", "KPAY")).status())
                .isEqualTo(403); // the admin is not a customer

        // Each customer sees only their own orders
        assertThat(call(HttpMethod.GET, "/api/orders", alice, null).list()).extracting(o -> ((Number) o.get("id")).longValue())
                .containsExactly(orderId);
        assertThat(call(HttpMethod.GET, "/api/orders", bob, null).list()).isEmpty();
        assertThat(call(HttpMethod.POST, "/api/orders/" + orderId + "/cancel", bob, null).status()).isEqualTo(404);

        // Kitchen works through the order; invalid jumps are rejected
        String statusUrl = "/api/admin/orders/" + orderId + "/status";
        assertThat(call(HttpMethod.PATCH, statusUrl, admin, Map.of("status", "COMPLETED")).status()).isEqualTo(409);
        assertThat(call(HttpMethod.PATCH, statusUrl, admin, Map.of("status", "PREPARING")).status()).isEqualTo(409);
        Resp paymentRequested = call(HttpMethod.POST, "/api/orders/" + orderId + "/payment/finished", alice, null);
        assertThat(paymentRequested.map()).containsEntry("paymentStatus", "AWAITING_CONFIRMATION");
        assertThat(call(HttpMethod.GET, "/api/admin/orders", admin, null).list())
                .anySatisfy(o -> assertThat(o).containsEntry("paymentStatus", "AWAITING_CONFIRMATION"));
        assertThat(call(HttpMethod.POST, "/api/admin/orders/" + orderId + "/payment/paid", admin, null).map())
                .containsEntry("paymentStatus", "PAID");
        assertThat(call(HttpMethod.PATCH, statusUrl, admin, Map.of("status", "PREPARING")).map())
                .containsEntry("status", "PREPARING");
        assertThat(call(HttpMethod.POST, "/api/orders/" + orderId + "/cancel", alice, null).status()).isEqualTo(409);
        assertThat(call(HttpMethod.GET, "/api/admin/orders?status=PREPARING", admin, null).list())
                .extracting(o -> ((Number) o.get("id")).longValue()).contains(orderId);
        assertThat(call(HttpMethod.PATCH, statusUrl, admin, Map.of("status", "READY")).status()).isEqualTo(200);
        Map<String, Object> readyOrder = call(HttpMethod.GET, "/api/orders", alice, null).list().stream()
                .filter(o -> ((Number) o.get("id")).longValue() == orderId)
                .findFirst().orElseThrow();
        assertThat(readyOrder).containsEntry("status", "READY");
        assertThat(call(HttpMethod.PATCH, statusUrl, admin, Map.of("status", "COMPLETED")).status()).isEqualTo(200);
        assertThat(call(HttpMethod.GET, "/api/orders", alice, null).list())
                .noneMatch(o -> ((Number) o.get("id")).longValue() == orderId);
        Map<String, Object> archivedOrder = call(HttpMethod.GET, "/api/admin/orders/history", admin, null).list().stream()
                .filter(o -> ((Number) o.get("id")).longValue() == orderId).findFirst().orElseThrow();
        assertThat(archivedOrder).containsEntry("customerVisible", false);
        assertThat(call(HttpMethod.PATCH, "/api/admin/orders/" + orderId + "/visibility", admin,
                Map.of("customerVisible", true)).map()).containsEntry("customerVisible", true);
        assertThat(call(HttpMethod.GET, "/api/orders", alice, null).list())
                .anySatisfy(o -> assertThat(((Number) o.get("id")).longValue()).isEqualTo(orderId));
        assertThat(call(HttpMethod.PATCH, "/api/admin/orders/" + orderId + "/visibility", admin,
                Map.of("customerVisible", false)).status()).isEqualTo(200);
        assertThat(call(HttpMethod.PATCH, statusUrl, admin, Map.of("status", "CANCELLED")).status()).isEqualTo(409);

        // Customer cancels a second order while it is still pending
        long second = id(call(HttpMethod.POST, "/api/orders", alice,
                Map.of("items", List.of(line(burger, 1)), "paymentMethod", "KPAY")));
        assertThat(call(HttpMethod.POST, "/api/orders/" + second + "/cancel", alice, null).map())
                .containsEntry("status", "CANCELLED");

        // Cash orders immediately notify the admin and can be confirmed as received.
        Resp cashOrder = call(HttpMethod.POST, "/api/orders", alice,
                Map.of("items", List.of(line(burger, 1)), "paymentMethod", "CASH"));
        assertThat(cashOrder.map()).containsEntry("paymentMethod", "CASH")
                .containsEntry("paymentStatus", "AWAITING_CONFIRMATION");
        long cashOrderId = id(cashOrder);
        assertThat(call(HttpMethod.POST, "/api/orders/" + cashOrderId + "/payment/finished", alice, null).status())
                .isEqualTo(409);
        assertThat(call(HttpMethod.GET, "/api/admin/orders", admin, null).list())
                .anySatisfy(o -> assertThat(o).containsEntry("id", cashOrderId)
                        .containsEntry("paymentMethod", "CASH")
                        .containsEntry("paymentStatus", "AWAITING_CONFIRMATION"));
        assertThat(call(HttpMethod.POST, "/api/admin/orders/" + cashOrderId + "/payment/paid", admin, null).map())
                .containsEntry("paymentStatus", "PAID");
        long cashCancelled = id(call(HttpMethod.POST, "/api/orders", alice,
                Map.of("items", List.of(line(burger, 1)), "paymentMethod", "CASH")));
        assertThat(call(HttpMethod.POST, "/api/orders/" + cashCancelled + "/cancel", alice, null).map())
                .containsEntry("status", "CANCELLED")
                .containsEntry("paymentStatus", "UNPAID");

        // Admin can record a verified transfer even if the customer could not submit the payment request.
        long manuallyVerified = id(call(HttpMethod.POST, "/api/orders", alice,
                Map.of("items", List.of(line(burger, 1)), "paymentMethod", "KPAY")));
        assertThat(call(HttpMethod.POST, "/api/admin/orders/" + manuallyVerified + "/payment/paid", admin, null).map())
                .containsEntry("paymentStatus", "PAID");
        assertThat(call(HttpMethod.PATCH, "/api/admin/orders/" + manuallyVerified + "/status", admin,
                Map.of("status", "PREPARING")).status()).isEqualTo(200);

        // Menu changes do not rewrite past orders
        assertThat(call(HttpMethod.PUT, "/api/admin/menu/items/" + burger, admin,
                Map.of("categoryId", categoryId, "name", "Renamed burger", "price", 4)).status()).isEqualTo(200);
        Resp updatedMenu = call(HttpMethod.GET, "/api/menu", alice, null);
        @SuppressWarnings("unchecked")
        Map<String, Object> updatedBurger = updatedMenu.list().stream()
                .flatMap(c -> ((List<Map<String, Object>>) c.get("items")).stream())
                .filter(i -> ((Number) i.get("id")).longValue() == burger).findFirst().orElseThrow();
        assertThat(updatedBurger).containsEntry("discountPercent", 20);
        assertThat(money(updatedBurger.get("finalPrice"))).isEqualByComparingTo("3.20");
        assertThat(call(HttpMethod.DELETE, "/api/admin/menu/categories/" + categoryId, admin, null).status())
                .isEqualTo(409); // still has items
        assertThat(call(HttpMethod.DELETE, "/api/admin/menu/items/" + burger, admin, null).status()).isEqualTo(204);
        assertThat(call(HttpMethod.DELETE, "/api/admin/menu/items/" + soda, admin, null).status()).isEqualTo(204);
        assertThat(call(HttpMethod.DELETE, "/api/admin/menu/items/" + expiredItem, admin, null).status()).isEqualTo(204);
        assertThat(call(HttpMethod.DELETE, "/api/admin/menu/categories/" + categoryId, admin, null).status())
                .isEqualTo(204);
        Map<String, Object> history = call(HttpMethod.GET, "/api/admin/orders/history", admin, null).list().stream()
                .filter(o -> ((Number) o.get("id")).longValue() == orderId).findFirst().orElseThrow();
        assertThat(money(history.get("total"))).isEqualByComparingTo("7.80");
        @SuppressWarnings("unchecked")
        Map<String, Object> firstLine = ((List<Map<String, Object>>) history.get("lines")).get(0);
        assertThat(firstLine).containsEntry("name", "Test burger").containsEntry("quantity", 3);

        // Deleting the customer's account keeps the order history for the kitchen
        Number aliceId = (Number) aliceAccount.get("id");
        assertThat(call(HttpMethod.DELETE, "/api/admin/users/" + aliceId, admin, null).status()).isEqualTo(204);
        assertThat(call(HttpMethod.GET, "/api/admin/orders", admin, null).list())
                .extracting(o -> ((Number) o.get("id")).longValue()).doesNotContain(orderId, second);
        assertThat(call(HttpMethod.GET, "/api/admin/orders/history", admin, null).list())
                .extracting(o -> ((Number) o.get("id")).longValue()).contains(orderId, second);
        assertThat(call(HttpMethod.DELETE, "/api/admin/orders/history/" + second, admin, null).status()).isEqualTo(204);
        assertThat(call(HttpMethod.GET, "/api/admin/orders/history", admin, null).list())
                .extracting(o -> ((Number) o.get("id")).longValue()).doesNotContain(second);
    }

    @Test
    void customizedOrderValidatesSelectionsPricesOnServerAndKeepsOptionSnapshots() throws Exception {
        String admin = (String) call(HttpMethod.POST, "/api/auth/login", null,
                Map.of("username", "superadmin", "password", "Admin@123")).map().get("token");
        long categoryId = id(call(HttpMethod.POST, "/api/admin/menu/categories", admin, Map.of("name", "Custom tests")));

        Map<String, Object> flavor = optionGroup("Choose flavor", "SINGLE", true, 1, 1, 0,
                List.of(option("Original", 0, true, true, 0), option("Spicy", 0, true, false, 1)));
        Map<String, Object> toppings = optionGroup("Extra toppings", "MULTIPLE", false, 0, 2, 1,
                List.of(option("Fried egg", 1400, true, false, 0), option("Cheese", 1800, true, false, 1),
                        option("Bacon", 2000, true, false, 2)));
        Map<String, Object> preparation = optionGroup("Preparation", "SINGLE", true, 1, 1, 2,
                List.of(option("Normal", 0, true, true, 0), option("Extra crispy", 0, true, false, 1)));
        Resp created = call(HttpMethod.POST, "/api/admin/menu/items", admin, Map.of(
                "categoryId", categoryId, "name", "Custom burger", "price", 5000,
                "optionGroups", List.of(flavor, toppings, preparation)));
        long itemId = id(created);

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> groups = (List<Map<String, Object>>) created.map().get("optionGroups");
        long originalId = optionId(groups, "Choose flavor", "Original");
        long spicyId = optionId(groups, "Choose flavor", "Spicy");
        long eggId = optionId(groups, "Extra toppings", "Fried egg");
        long cheeseId = optionId(groups, "Extra toppings", "Cheese");
        long baconId = optionId(groups, "Extra toppings", "Bacon");
        long normalId = optionId(groups, "Preparation", "Normal");

        Map<String, Object> customer = createQrUser(admin, "custom.food", "Custom Food Customer");
        String customerToken = qrLogin(customer);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> customerGroups = (List<Map<String, Object>>) call(HttpMethod.GET, "/api/menu", customerToken, null)
                .list().stream().flatMap(section -> ((List<Map<String, Object>>) section.get("items")).stream())
                .filter(item -> ((Number) item.get("id")).longValue() == itemId).findFirst().orElseThrow().get("optionGroups");
        assertThat(customerGroups).hasSize(3);
        assertThat(customerGroups).anySatisfy(group -> assertThat(group).containsEntry("selectionType", "MULTIPLE"));

        assertThat(call(HttpMethod.POST, "/api/orders", customerToken, Map.of(
                "items", List.of(Map.of("menuItemId", itemId, "quantity", 1, "selectedOptionIds", List.of())),
                "paymentMethod", "KPAY")).status()).isEqualTo(400); // required flavor and preparation
        assertThat(call(HttpMethod.POST, "/api/orders", customerToken, Map.of(
                "items", List.of(Map.of("menuItemId", itemId, "quantity", 1,
                        "selectedOptionIds", List.of(originalId, spicyId, normalId))), "paymentMethod", "KPAY")).status())
                .isEqualTo(400); // radio group cannot have two selections
        assertThat(call(HttpMethod.POST, "/api/orders", customerToken, Map.of(
                "items", List.of(Map.of("menuItemId", itemId, "quantity", 1,
                        "selectedOptionIds", List.of(originalId, eggId, cheeseId, baconId, normalId))), "paymentMethod", "KPAY")).status())
                .isEqualTo(400); // checkbox maximum is enforced

        Resp placed = call(HttpMethod.POST, "/api/orders", customerToken, Map.of(
                "items", List.of(
                        Map.of("menuItemId", itemId, "quantity", 2, "selectedOptionIds", List.of(originalId, eggId, normalId), "note", "no salt"),
                        Map.of("menuItemId", itemId, "quantity", 1, "selectedOptionIds", List.of(spicyId, cheeseId, baconId, normalId))),
                "paymentMethod", "KPAY", "note", "handle carefully"));
        assertThat(placed.status()).isEqualTo(201);
        assertThat(money(placed.map().get("total"))).isEqualByComparingTo("21600.00");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> lines = (List<Map<String, Object>>) placed.map().get("lines");
        assertThat(lines).hasSize(2);
        assertThat(money(lines.get(0).get("unitPrice"))).isEqualByComparingTo("6400.00");
        assertThat(lines.get(0)).containsEntry("note", "no salt");

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> adminGroups = (List<Map<String, Object>>) call(HttpMethod.GET, "/api/admin/menu", admin, null)
                .list().stream().flatMap(section -> ((List<Map<String, Object>>) section.get("items")).stream())
                .filter(item -> ((Number) item.get("id")).longValue() == itemId).findFirst().orElseThrow().get("optionGroups");
        Map<String, Object> changedGroups = new HashMap<>();
        for (Map<String, Object> group : adminGroups) {
            List<Map<String, Object>> options = (List<Map<String, Object>>) group.get("options");
            for (Map<String, Object> option : options) {
                if ("Cheese".equals(option.get("name"))) option.put("additionalPrice", 99000);
            }
            changedGroups.put((String) group.get("name"), group);
        }
        assertThat(call(HttpMethod.PUT, "/api/admin/menu/items/" + itemId, admin, Map.of(
                "categoryId", categoryId, "name", "Custom burger", "price", 5000,
                "optionGroups", List.copyOf(changedGroups.values()))).status()).isEqualTo(200);

        @SuppressWarnings("unchecked")
        Map<String, Object> savedOrder = call(HttpMethod.GET, "/api/orders", customerToken, null).list().stream()
                .filter(order -> ((Number) order.get("id")).longValue() == id(placed)).findFirst().orElseThrow();
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> savedLines = (List<Map<String, Object>>) savedOrder.get("lines");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> snapshots = (List<Map<String, Object>>) savedLines.get(1).get("selectedOptions");
        assertThat(snapshots).anySatisfy(option -> assertThat(option).containsEntry("name", "Cheese")
                .satisfies(entry -> assertThat(money(entry.get("additionalPrice"))).isEqualByComparingTo("1800.00")));
        assertThat(money(savedLines.get(1).get("unitPrice"))).isEqualByComparingTo("8800.00");
    }

    private static Map<String, Object> optionGroup(String name, String type, boolean required,
            int min, int max, int order, List<Map<String, Object>> options) {
        return Map.of("name", name, "selectionType", type, "required", required,
                "minSelections", min, "maxSelections", max, "displayOrder", order,
                "active", true, "options", options);
    }

    private static Map<String, Object> option(String name, int price, boolean available,
            boolean defaultSelected, int order) {
        return Map.of("name", name, "additionalPrice", price, "available", available,
                "defaultSelected", defaultSelected, "displayOrder", order);
    }

    @SuppressWarnings("unchecked")
    private static long optionId(List<Map<String, Object>> groups, String groupName, String optionName) {
        Map<String, Object> group = groups.stream().filter(candidate -> groupName.equals(candidate.get("name"))).findFirst().orElseThrow();
        return ((List<Map<String, Object>>) group.get("options")).stream()
                .filter(option -> optionName.equals(option.get("name"))).map(option -> ((Number) option.get("id")).longValue())
                .findFirst().orElseThrow();
    }

    private static Map<String, Object> line(long menuItemId, int quantity) {
        Map<String, Object> line = new HashMap<>();
        line.put("menuItemId", menuItemId);
        line.put("quantity", quantity);
        return line;
    }

    /** Creates a QR account and returns its user map with the decoded QR text under "qrText". */
    @SuppressWarnings("unchecked")
    private Map<String, Object> createQrUser(String adminToken, String username, String fullName) throws Exception {
        Resp created = call(HttpMethod.POST, "/api/admin/users", adminToken,
                Map.of("username", username, "fullName", fullName));
        assertThat(created.status()).isEqualTo(201);
        Map<String, Object> user = new HashMap<>((Map<String, Object>) created.map().get("user"));
        user.put("qrText", decodeQr((String) created.map().get("qrImage")));
        return user;
    }

    private String qrLogin(Map<String, Object> account) {
        Resp login = call(HttpMethod.POST, "/api/auth/qr-login", null, Map.of("qrCode", account.get("qrText")));
        assertThat(login.status()).isEqualTo(200);
        return (String) login.map().get("token");
    }

    private static long id(Resp resp) {
        assertThat(resp.status()).isBetween(200, 201);
        return ((Number) resp.map().get("id")).longValue();
    }

    private static BigDecimal money(Object value) {
        return new BigDecimal(String.valueOf(value));
    }

    private static byte[] pngImage() throws Exception {
        BufferedImage image = new BufferedImage(2, 2, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        ImageIO.write(image, "png", output);
        return output.toByteArray();
    }

    private Resp uploadImage(HttpMethod method, String path, String token, byte[] image) {
        HttpHeaders imageHeaders = new HttpHeaders();
        imageHeaders.setContentType(MediaType.IMAGE_PNG);
        MultiValueMap<String, Object> parts = new LinkedMultiValueMap<>();
        parts.add("image", new HttpEntity<>(new ByteArrayResource(image) {
            @Override
            public String getFilename() {
                return "payment.png";
            }
        }, imageHeaders));
        RestClient.RequestBodySpec spec = client.method(method).uri(path)
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .header("Authorization", "Bearer " + token)
                .body(parts);
        return spec.exchange((req, res) -> {
            byte[] bytes = res.getBody().readAllBytes();
            Object parsed = bytes.length == 0 ? Map.of() : JSON.readValue(bytes, Object.class);
            return new Resp(res.getStatusCode().value(), parsed);
        });
    }

    private static String decodeQr(String dataUrl) throws Exception {
        byte[] png = Base64.getDecoder().decode(dataUrl.substring(dataUrl.indexOf(',') + 1));
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(png));
        BinaryBitmap bitmap = new BinaryBitmap(new HybridBinarizer(new BufferedImageLuminanceSource(image)));
        return new QRCodeReader().decode(bitmap).getText();
    }

    private Resp call(HttpMethod method, String path, String token, Object body) {
        RestClient.RequestBodySpec spec = client.method(method).uri(path);
        if (token != null) {
            spec.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            spec.contentType(MediaType.APPLICATION_JSON).body(body);
        }
        return spec.exchange((req, res) -> {
            byte[] bytes = res.getBody().readAllBytes();
            Object parsed = bytes.length == 0 ? Map.of() : JSON.readValue(bytes, Object.class);
            return new Resp(res.getStatusCode().value(), parsed);
        });
    }

    private Resp callMultipart(HttpMethod method, String path, String token, Map<String, Object> item, byte[] image) {
        HttpHeaders itemHeaders = new HttpHeaders();
        itemHeaders.setContentType(MediaType.APPLICATION_JSON);
        HttpHeaders imageHeaders = new HttpHeaders();
        imageHeaders.setContentType(MediaType.IMAGE_PNG);
        MultiValueMap<String, Object> parts = new LinkedMultiValueMap<>();
        parts.add("item", new HttpEntity<>(item, itemHeaders));
        parts.add("image", new HttpEntity<>(new ByteArrayResource(image) {
            @Override
            public String getFilename() {
                return "food.png";
            }
        }, imageHeaders));

        RestClient.RequestBodySpec spec = client.method(method).uri(path)
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .header("Authorization", "Bearer " + token)
                .body(parts);
        return spec.exchange((req, res) -> {
            byte[] bytes = res.getBody().readAllBytes();
            Object parsed = bytes.length == 0 ? Map.of() : JSON.readValue(bytes, Object.class);
            return new Resp(res.getStatusCode().value(), parsed);
        });
    }
}
