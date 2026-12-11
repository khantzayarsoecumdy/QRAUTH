package com.example.qrlogin.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app")
public record AppProperties(Jwt jwt, SuperAdmin superAdmin, Cors cors) {

    public record Jwt(String secret, long expirationMinutes) {}

    public record SuperAdmin(String username, String password, String fullName) {}

    public record Cors(List<String> allowedOrigins) {}
}
