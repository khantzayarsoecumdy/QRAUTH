package com.example.qrlogin.auth;

import com.example.qrlogin.auth.AuthDtos.AuthResponse;
import com.example.qrlogin.common.ApiException;
import com.example.qrlogin.qr.QrCodeService;
import com.example.qrlogin.security.JwtService;
import com.example.qrlogin.user.AppUser;
import com.example.qrlogin.user.AppUserRepository;
import com.example.qrlogin.user.Role;
import com.example.qrlogin.user.UserDto;
import java.time.Instant;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final QrCodeService qrCodeService;
    private final JwtService jwtService;
    /** Compared against when the username does not exist, so response time does not reveal valid usernames. */
    private final String dummyPasswordHash;

    public AuthService(AppUserRepository users, PasswordEncoder passwordEncoder,
                       QrCodeService qrCodeService, JwtService jwtService) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.qrCodeService = qrCodeService;
        this.jwtService = jwtService;
        this.dummyPasswordHash = passwordEncoder.encode("timing-equalizer-not-a-real-password");
    }

    /** Username + password login. Only accounts that have a password (the super admin) can use it. */
    @Transactional
    public AuthResponse passwordLogin(String username, String password) {
        Optional<AppUser> found = users.findByUsernameIgnoreCase(username.trim());
        String hash = found.map(AppUser::getPasswordHash).orElse(null);
        boolean matches = passwordEncoder.matches(password, hash != null ? hash : dummyPasswordHash);

        if (!matches || hash == null || found.get().getRole() != Role.SUPER_ADMIN) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid username or password");
        }
        AppUser user = found.get();
        if (!user.isEnabled()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "This account has been disabled");
        }
        return loginSucceeded(user);
    }

    /** Login with the text decoded from a scanned QR code. */
    @Transactional
    public AuthResponse qrLogin(String scannedText) {
        AppUser user = qrCodeService.extractSecret(scannedText)
                .map(qrCodeService::hash)
                .flatMap(users::findByQrTokenHash)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED,
                        "This QR code is not valid. It may have been replaced by a new one."));
        if (!user.isEnabled()) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "This account has been disabled. Please contact your administrator.");
        }
        return loginSucceeded(user);
    }

    @Transactional(readOnly = true)
    public UserDto currentUser(Long userId) {
        return users.findById(userId)
                .map(UserDto::from)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Session is no longer valid"));
    }

    private AuthResponse loginSucceeded(AppUser user) {
        user.setLastLoginAt(Instant.now());
        return new AuthResponse(jwtService.issue(user), UserDto.from(user));
    }
}
