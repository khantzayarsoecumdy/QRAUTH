package com.example.qrlogin;

import static org.assertj.core.api.Assertions.assertThat;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.client.j2se.BufferedImageLuminanceSource;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.util.Base64;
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
                "spring.datasource.url=jdbc:h2:mem:qrlogin-test;DB_CLOSE_DELAY=-1",
                "spring.jpa.hibernate.ddl-auto=create-drop"
        })
class QrLoginFlowTest {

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
    void superAdminCreatesQrAccountAndUserLogsInByScanningIt() throws Exception {
        // Super admin logs in with password
        Resp adminLogin = call(HttpMethod.POST, "/api/auth/login", null,
                Map.of("username", "superadmin", "password", "Admin@123"));
        assertThat(adminLogin.status()).isEqualTo(200);
        String adminToken = (String) adminLogin.map().get("token");

        // Wrong password / non-admin cannot use password login
        assertThat(call(HttpMethod.POST, "/api/auth/login", null,
                Map.of("username", "superadmin", "password", "wrong")).status()).isEqualTo(401);

        // Admin endpoints require a token
        assertThat(call(HttpMethod.GET, "/api/admin/users", null, null).status()).isEqualTo(401);

        // Create a QR account
        Resp created = call(HttpMethod.POST, "/api/admin/users", adminToken,
                Map.of("username", "john.doe", "fullName", "John Doe", "email", "john@example.com"));
        assertThat(created.status()).isEqualTo(201);
        @SuppressWarnings("unchecked")
        Number userId = (Number) ((Map<String, Object>) created.map().get("user")).get("id");
        String qrText = decodeQr((String) created.map().get("qrImage"));
        assertThat(qrText).startsWith("QRLOGIN:");

        // Duplicate username rejected
        assertThat(call(HttpMethod.POST, "/api/admin/users", adminToken,
                Map.of("username", "JOHN.DOE", "fullName", "Other")).status()).isEqualTo(409);

        // User logs in by scanning the QR
        Resp qrLogin = call(HttpMethod.POST, "/api/auth/qr-login", null, Map.of("qrCode", qrText));
        assertThat(qrLogin.status()).isEqualTo(200);
        String userToken = (String) qrLogin.map().get("token");
        Resp me = call(HttpMethod.GET, "/api/auth/me", userToken, null);
        assertThat(me.status()).isEqualTo(200);
        assertThat(me.map()).containsEntry("username", "john.doe").containsEntry("role", "USER");

        // A QR user cannot access admin endpoints
        assertThat(call(HttpMethod.GET, "/api/admin/users", userToken, null).status()).isEqualTo(403);

        // Random / foreign QR codes are rejected
        assertThat(call(HttpMethod.POST, "/api/auth/qr-login", null,
                Map.of("qrCode", "https://example.com")).status()).isEqualTo(401);

        // Regenerating the QR invalidates the old QR and the existing session
        Resp regenerated = call(HttpMethod.POST, "/api/admin/users/" + userId + "/regenerate-qr", adminToken, null);
        assertThat(regenerated.status()).isEqualTo(200);
        String newQrText = decodeQr((String) regenerated.map().get("qrImage"));
        assertThat(newQrText).isNotEqualTo(qrText);
        assertThat(call(HttpMethod.POST, "/api/auth/qr-login", null, Map.of("qrCode", qrText)).status()).isEqualTo(401);
        assertThat(call(HttpMethod.GET, "/api/auth/me", userToken, null).status()).isEqualTo(401);
        Resp newLogin = call(HttpMethod.POST, "/api/auth/qr-login", null, Map.of("qrCode", newQrText));
        assertThat(newLogin.status()).isEqualTo(200);
        String newUserToken = (String) newLogin.map().get("token");

        // Disabling the account blocks QR login and kills the session
        assertThat(call(HttpMethod.PATCH, "/api/admin/users/" + userId + "/status", adminToken,
                Map.of("enabled", false)).status()).isEqualTo(200);
        assertThat(call(HttpMethod.POST, "/api/auth/qr-login", null, Map.of("qrCode", newQrText)).status()).isEqualTo(403);
        assertThat(call(HttpMethod.GET, "/api/auth/me", newUserToken, null).status()).isEqualTo(401);

        // Re-enable, then delete
        assertThat(call(HttpMethod.PATCH, "/api/admin/users/" + userId + "/status", adminToken,
                Map.of("enabled", true)).status()).isEqualTo(200);
        assertThat(call(HttpMethod.POST, "/api/auth/qr-login", null, Map.of("qrCode", newQrText)).status()).isEqualTo(200);
        assertThat(call(HttpMethod.DELETE, "/api/admin/users/" + userId, adminToken, null).status()).isEqualTo(204);
        assertThat(call(HttpMethod.POST, "/api/auth/qr-login", null, Map.of("qrCode", newQrText)).status()).isEqualTo(401);
    }

    @Test
    void validationErrorsAreReported() {
        String adminToken = (String) call(HttpMethod.POST, "/api/auth/login", null,
                Map.of("username", "superadmin", "password", "Admin@123")).map().get("token");
        Resp bad = call(HttpMethod.POST, "/api/admin/users", adminToken, Map.of("username", "a b", "fullName", ""));
        assertThat(bad.status()).isEqualTo(400);
        assertThat(bad.map()).containsKey("message");
    }

    @Test
    void superAdminCreatesAdminsWithRevocableScopedPermissions() {
        String superAdmin = (String) call(HttpMethod.POST, "/api/auth/login", null,
                Map.of("username", "superadmin", "password", "Admin@123")).map().get("token");
        Resp created = call(HttpMethod.POST, "/api/admin/admins", superAdmin, Map.of(
                "username", "kitchen.manager",
                "fullName", "Kitchen Manager",
                "password", "Kitchen@123",
                "permissions", java.util.List.of("MENU")));
        assertThat(created.status()).isEqualTo(201);
        Number adminId = (Number) created.map().get("id");
        assertThat(created.map()).containsEntry("role", "ADMIN").containsEntry("permissions", java.util.List.of("MENU"));

        Resp login = call(HttpMethod.POST, "/api/auth/login", null,
                Map.of("username", "kitchen.manager", "password", "Kitchen@123"));
        assertThat(login.status()).isEqualTo(200);
        String adminToken = (String) login.map().get("token");
        assertThat(call(HttpMethod.POST, "/api/admin/menu/categories", adminToken,
                Map.of("name", "Delegated admin category")).status()).isEqualTo(201);
        assertThat(call(HttpMethod.GET, "/api/admin/users", adminToken, null).status()).isEqualTo(403);
        assertThat(call(HttpMethod.GET, "/api/admin/admins", adminToken, null).status()).isEqualTo(403);
        assertThat(call(HttpMethod.GET, "/api/admin/orders/history", adminToken, null).status()).isEqualTo(403);

        assertThat(call(HttpMethod.PATCH, "/api/admin/admins/" + adminId + "/permissions", superAdmin,
                Map.of("permissions", java.util.List.of("ORDER_HISTORY", "DELETE_HISTORY", "ORDER_VISIBILITY"))).status())
                .isEqualTo(200);
        assertThat(call(HttpMethod.GET, "/api/auth/me", adminToken, null).status()).isEqualTo(401);

        String updatedToken = (String) call(HttpMethod.POST, "/api/auth/login", null,
                Map.of("username", "kitchen.manager", "password", "Kitchen@123")).map().get("token");
        Resp history = call(HttpMethod.GET, "/api/admin/orders/history", updatedToken, null);
        assertThat(history.status()).isEqualTo(200);
        assertThat(history.list()).isEmpty();
        assertThat(call(HttpMethod.POST, "/api/admin/menu/categories", updatedToken,
                Map.of("name", "No menu permission")).status()).isEqualTo(403);
        assertThat(call(HttpMethod.DELETE, "/api/admin/admins/" + adminId, updatedToken, null).status()).isEqualTo(403);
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
            Object parsedBody = bytes.length == 0 ? Map.of() : JSON.readValue(bytes, Object.class);
            return new Resp(res.getStatusCode().value(), parsedBody);
        });
    }
}
