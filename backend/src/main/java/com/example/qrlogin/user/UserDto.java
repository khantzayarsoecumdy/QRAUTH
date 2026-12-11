package com.example.qrlogin.user;

import java.time.Instant;
import java.util.EnumSet;
import java.util.Set;

public record UserDto(
        Long id,
        String username,
        String fullName,
        String email,
        Role role,
        boolean enabled,
        Instant createdAt,
        Instant lastLoginAt,
        Instant qrIssuedAt,
        Set<AdminPermission> permissions) {

    public static UserDto from(AppUser u) {
        return new UserDto(u.getId(), u.getUsername(), u.getFullName(), u.getEmail(), u.getRole(),
                u.isEnabled(), u.getCreatedAt(), u.getLastLoginAt(), u.getQrIssuedAt(),
                Set.copyOf(u.getRole() == Role.SUPER_ADMIN ? EnumSet.allOf(AdminPermission.class) : u.getPermissions()));
    }
}
