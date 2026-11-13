package com.example.qrlogin.user;

import java.time.Instant;

public record UserDto(
        Long id,
        String username,
        String fullName,
        String email,
        Role role,
        boolean enabled,
        Instant createdAt,
        Instant lastLoginAt,
        Instant qrIssuedAt) {

    public static UserDto from(AppUser u) {
        return new UserDto(u.getId(), u.getUsername(), u.getFullName(), u.getEmail(), u.getRole(),
                u.isEnabled(), u.getCreatedAt(), u.getLastLoginAt(), u.getQrIssuedAt());
    }
}
