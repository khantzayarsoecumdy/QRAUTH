package com.example.qrlogin.auth;

import com.example.qrlogin.user.UserDto;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class AuthDtos {

    private AuthDtos() {}

    public record PasswordLoginRequest(
            @NotBlank(message = "Username is required") String username,
            @NotBlank(message = "Password is required") String password) {}

    public record QrLoginRequest(
            @NotBlank(message = "QR code content is required")
            @Size(max = 200, message = "Not a valid login QR code") String qrCode) {}

    public record AuthResponse(String token, UserDto user) {}
}
