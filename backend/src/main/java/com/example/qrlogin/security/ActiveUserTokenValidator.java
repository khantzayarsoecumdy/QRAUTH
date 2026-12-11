package com.example.qrlogin.security;

import com.example.qrlogin.user.AppUserRepository;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

/**
 * Rejects tokens whose user was deleted or disabled, or whose QR code was regenerated
 * after the token was issued (token version mismatch). This makes revocation immediate
 * instead of waiting for the JWT to expire.
 */
@Component
public class ActiveUserTokenValidator implements OAuth2TokenValidator<Jwt> {

    private static final OAuth2TokenValidatorResult REVOKED = OAuth2TokenValidatorResult.failure(
            new OAuth2Error(OAuth2ErrorCodes.INVALID_TOKEN, "Session is no longer valid", null));

    private final AppUserRepository users;

    public ActiveUserTokenValidator(AppUserRepository users) {
        this.users = users;
    }

    @Override
    public OAuth2TokenValidatorResult validate(Jwt jwt) {
        Long userId = JwtService.userId(jwt);
        if (userId == null || !(jwt.getClaim(JwtService.TOKEN_VERSION_CLAIM) instanceof Number tokenVersion)) {
            return REVOKED;
        }
        return users.findById(userId)
                .filter(u -> u.isEnabled() && u.getTokenVersion() == tokenVersion.intValue())
                .map(u -> OAuth2TokenValidatorResult.success())
                .orElse(REVOKED);
    }
}
