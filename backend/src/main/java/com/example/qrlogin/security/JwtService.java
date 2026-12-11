package com.example.qrlogin.security;

import com.example.qrlogin.config.AppProperties;
import com.example.qrlogin.user.AdminPermission;
import com.example.qrlogin.user.AppUser;
import com.example.qrlogin.user.Role;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.stream.Stream;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

    public static final String USER_ID_CLAIM = "uid";
    public static final String TOKEN_VERSION_CLAIM = "tv";
    public static final String ROLES_CLAIM = "roles";
    public static final String PERMISSIONS_CLAIM = "permissions";

    private final JwtEncoder encoder;
    private final long expirationMinutes;

    public JwtService(JwtEncoder encoder, AppProperties props) {
        this.encoder = encoder;
        this.expirationMinutes = props.jwt().expirationMinutes();
    }

    public String issue(AppUser user) {
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("qr-login")
                .issuedAt(now)
                .expiresAt(now.plus(expirationMinutes, ChronoUnit.MINUTES))
                .subject(user.getUsername())
                .claim(USER_ID_CLAIM, user.getId())
                .claim(TOKEN_VERSION_CLAIM, user.getTokenVersion())
                .claim(ROLES_CLAIM, List.of(user.getRole().name()))
                .claim(PERMISSIONS_CLAIM, user.getRole() == Role.SUPER_ADMIN
                        ? Stream.of(AdminPermission.values()).map(Enum::name).toList()
                        : user.getPermissions().stream().map(Enum::name).toList())
                .build();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }

    public static Long userId(Jwt jwt) {
        Object uid = jwt.getClaim(USER_ID_CLAIM);
        return uid instanceof Number n ? n.longValue() : null;
    }
}
