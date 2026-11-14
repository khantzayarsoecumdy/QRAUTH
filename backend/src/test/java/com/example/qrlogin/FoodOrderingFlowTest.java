package com.example.qrlogin;

import static org.assertj.core.api.Assertions.assertThat;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.client.j2se.BufferedImageLuminanceSource;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "spring.datasource.url=jdbc:h2:mem:food-ordering-test;DB_CLOSE_DELAY=-1",
                "spring.jpa.hibernate.ddl-auto=create-drop"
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

        long burger = id(call(HttpMethod.POST, "/api/admin/menu/items", admin,
                Map.of("categoryId", categoryId, "name", "Test burger", "price", 3.25)));
        long soda = id(call(HttpMethod.POST, "/api/admin/menu/items", admin,
                Map.of("categoryId", categoryId, "name", "Test soda", "price", 1.1, "available", false)));
        assertThat(call(HttpMethod.POST, "/api/admin/menu/items", admin,
                Map.of("categoryId", categoryId, "name", "Bad", "price", -1)).status()).isEqualTo(400);
        assertThat(call(HttpMethod.POST, "/api/admin/menu/items", admin,
                Map.of("categoryId", categoryId, "name", "Bad", "price", 1, "imageUrl", "javascript:alert(1)")).status())
                .isEqualTo(400);

        // Two customers sign in with their QR codes
        Map<String, Object> aliceAccount = createQrUser(admin, "alice.food", "Alice Food");
        String alice = qrLogin(aliceAccount);
        String bob = qrLogin(createQrUser(admin, "bob.food", "Bob Food"));

        // Customers can read the menu but not change it
        Resp menu = call(HttpMethod.GET, "/api/menu", alice, null);
        assertThat(menu.status()).isEqualTo(200);
        assertThat(menu.list()).anySatisfy(c -> assertThat(c.get("name")).isEqualTo("Test specials"));
        assertThat(call(HttpMethod.POST, "/api/admin/menu/items", alice,
                Map.of("categoryId", categoryId, "name", "Hack", "price", 0)).status()).isEqualTo(403);
        assertThat(call(HttpMethod.GET, "/api/admin/orders", alice, null).status()).isEqualTo(403);

        // Place an order: duplicate lines are merged, the total comes from the server's prices
        Resp placed = call(HttpMethod.POST, "/api/orders", alice, Map.of(
                "items", List.of(line(burger, 2), line(burger, 1)),
                "note", "  no onions  "));
        assertThat(placed.status()).isEqualTo(201);
        long orderId = id(placed);
        assertThat(placed.map()).containsEntry("status", "PENDING").containsEntry("note", "no onions")
                .containsEntry("customerUsername", "alice.food");
        assertThat(money(placed.map().get("total"))).isEqualByComparingTo("9.75");
        assertThat((List<?>) placed.map().get("lines")).hasSize(1);

        // Invalid orders
        assertThat(call(HttpMethod.POST, "/api/orders", alice, Map.of("items", List.of(line(soda, 1)))).status())
                .isEqualTo(409); // sold out
        assertThat(call(HttpMethod.POST, "/api/orders", alice, Map.of("items", List.of(line(999_999, 1)))).status())
                .isEqualTo(409); // not on the menu
        assertThat(call(HttpMethod.POST, "/api/orders", alice, Map.of("items", List.of())).status()).isEqualTo(400);
        assertThat(call(HttpMethod.POST, "/api/orders", alice, Map.of("items", List.of(line(burger, 0)))).status())
                .isEqualTo(400);
        assertThat(call(HttpMethod.POST, "/api/orders", alice,
                Map.of("items", List.of(line(burger, 30), line(burger, 30)))).status()).isEqualTo(400);
        assertThat(call(HttpMethod.POST, "/api/orders", admin, Map.of("items", List.of(line(burger, 1)))).status())
                .isEqualTo(403); // the admin is not a customer

        // Each customer sees only their own orders
        assertThat(call(HttpMethod.GET, "/api/orders", alice, null).list()).extracting(o -> ((Number) o.get("id")).longValue())
                .containsExactly(orderId);
        assertThat(call(HttpMethod.GET, "/api/orders", bob, null).list()).isEmpty();
        assertThat(call(HttpMethod.POST, "/api/orders/" + orderId + "/cancel", bob, null).status()).isEqualTo(404);

        // Kitchen works through the order; invalid jumps are rejected
        String statusUrl = "/api/admin/orders/" + orderId + "/status";
        assertThat(call(HttpMethod.PATCH, statusUrl, admin, Map.of("status", "COMPLETED")).status()).isEqualTo(409);
        assertThat(call(HttpMethod.PATCH, statusUrl, admin, Map.of("status", "PREPARING")).map())
                .containsEntry("status", "PREPARING");
        assertThat(call(HttpMethod.POST, "/api/orders/" + orderId + "/cancel", alice, null).status()).isEqualTo(409);
        assertThat(call(HttpMethod.GET, "/api/admin/orders?status=PREPARING", admin, null).list())
                .extracting(o -> ((Number) o.get("id")).longValue()).contains(orderId);
        assertThat(call(HttpMethod.PATCH, statusUrl, admin, Map.of("status", "READY")).status()).isEqualTo(200);
        assertThat(call(HttpMethod.PATCH, statusUrl, admin, Map.of("status", "COMPLETED")).status()).isEqualTo(200);
        assertThat(call(HttpMethod.PATCH, statusUrl, admin, Map.of("status", "CANCELLED")).status()).isEqualTo(409);

        // Customer cancels a second order while it is still pending
        long second = id(call(HttpMethod.POST, "/api/orders", alice, Map.of("items", List.of(line(burger, 1)))));
        assertThat(call(HttpMethod.POST, "/api/orders/" + second + "/cancel", alice, null).map())
                .containsEntry("status", "CANCELLED");

        // Menu changes do not rewrite past orders
        assertThat(call(HttpMethod.PUT, "/api/admin/menu/items/" + burger, admin,
                Map.of("categoryId", categoryId, "name", "Renamed burger", "price", 4)).status()).isEqualTo(200);
        assertThat(call(HttpMethod.DELETE, "/api/admin/menu/categories/" + categoryId, admin, null).status())
                .isEqualTo(409); // still has items
        assertThat(call(HttpMethod.DELETE, "/api/admin/menu/items/" + burger, admin, null).status()).isEqualTo(204);
        assertThat(call(HttpMethod.DELETE, "/api/admin/menu/items/" + soda, admin, null).status()).isEqualTo(204);
        assertThat(call(HttpMethod.DELETE, "/api/admin/menu/categories/" + categoryId, admin, null).status())
                .isEqualTo(204);
        Map<String, Object> history = call(HttpMethod.GET, "/api/orders", alice, null).list().stream()
                .filter(o -> ((Number) o.get("id")).longValue() == orderId).findFirst().orElseThrow();
        assertThat(money(history.get("total"))).isEqualByComparingTo("9.75");
        @SuppressWarnings("unchecked")
        Map<String, Object> firstLine = ((List<Map<String, Object>>) history.get("lines")).get(0);
        assertThat(firstLine).containsEntry("name", "Test burger").containsEntry("quantity", 3);

        // Deleting the customer's account keeps the order history for the kitchen
        Number aliceId = (Number) aliceAccount.get("id");
        assertThat(call(HttpMethod.DELETE, "/api/admin/users/" + aliceId, admin, null).status()).isEqualTo(204);
        assertThat(call(HttpMethod.GET, "/api/admin/orders", admin, null).list()).extracting(o -> ((Number) o.get("id")).longValue())
                .contains(orderId, second);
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
}
