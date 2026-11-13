package com.example.qrlogin.auth;

import com.example.qrlogin.auth.AuthDtos.AuthResponse;
import com.example.qrlogin.auth.AuthDtos.PasswordLoginRequest;
import com.example.qrlogin.auth.AuthDtos.QrLoginRequest;
import com.example.qrlogin.security.JwtService;
import com.example.qrlogin.user.UserDto;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    /** Super admin login. */
    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody PasswordLoginRequest request) {
        return authService.passwordLogin(request.username(), request.password());
    }

    /** User login: body is the raw text decoded from the QR code. */
    @PostMapping("/qr-login")
    public AuthResponse qrLogin(@Valid @RequestBody QrLoginRequest request) {
        return authService.qrLogin(request.qrCode());
    }

    @GetMapping("/me")
    public UserDto me(@AuthenticationPrincipal Jwt jwt) {
        return authService.currentUser(JwtService.userId(jwt));
    }
}
