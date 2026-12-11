package com.example.qrlogin.admin;

import com.example.qrlogin.user.UserDto;
import com.example.qrlogin.user.AdminPermission;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.NotEmpty;
import java.util.Set;

public final class AdminDtos {

    private AdminDtos() {}

    public record CreateUserRequest(
            @NotBlank(message = "Username is required")
            @Pattern(regexp = "^[A-Za-z0-9._-]{3,50}$",
                    message = "Username must be 3-50 characters: letters, digits, '.', '_' or '-'")
            String username,

            @NotBlank(message = "Full name is required")
            @Size(max = 100, message = "Full name must be at most 100 characters")
            String fullName,

            @Email(message = "Email address is not valid")
            @Size(max = 150, message = "Email must be at most 150 characters")
            String email) {}

    public record UpdateStatusRequest(@NotNull(message = "enabled is required") Boolean enabled) {}

    /**
     * Returned when a QR is created or regenerated. {@code qrImage} is a PNG data URL;
     * it cannot be retrieved again later because only a hash of the secret is stored.
     */
    public record QrAccountResponse(UserDto user, String qrImage) {}

    public record CreateAdminRequest(
            @NotBlank(message = "Username is required")
            @Pattern(regexp = "^[A-Za-z0-9._-]{3,50}$",
                    message = "Username must be 3-50 characters: letters, digits, '.', '_' or '-'")
            String username,

            @NotBlank(message = "Full name is required")
            @Size(max = 100, message = "Full name must be at most 100 characters")
            String fullName,

            @Email(message = "Email address is not valid")
            @Size(max = 150, message = "Email must be at most 150 characters")
            String email,

            @NotBlank(message = "Password is required")
            @Size(min = 8, max = 100, message = "Password must be 8-100 characters")
            String password,

            @NotEmpty(message = "Select at least one permission")
            Set<AdminPermission> permissions) {}

    public record UpdateAdminPermissionsRequest(
            @NotEmpty(message = "Select at least one permission") Set<AdminPermission> permissions) {}
}
