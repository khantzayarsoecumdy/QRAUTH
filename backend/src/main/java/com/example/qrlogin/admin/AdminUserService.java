package com.example.qrlogin.admin;

import com.example.qrlogin.admin.AdminDtos.CreateUserRequest;
import com.example.qrlogin.admin.AdminDtos.QrAccountResponse;
import com.example.qrlogin.common.ApiException;
import com.example.qrlogin.qr.QrCodeService;
import com.example.qrlogin.user.AppUser;
import com.example.qrlogin.user.AppUserRepository;
import com.example.qrlogin.user.Role;
import com.example.qrlogin.user.UserDto;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Super-admin management of QR login accounts (role USER). */
@Service
public class AdminUserService {

    private final AppUserRepository users;
    private final QrCodeService qrCodeService;

    public AdminUserService(AppUserRepository users, QrCodeService qrCodeService) {
        this.users = users;
        this.qrCodeService = qrCodeService;
    }

    @Transactional(readOnly = true)
    public List<UserDto> listQrUsers() {
        return users.findAllByRoleOrderByCreatedAtDesc(Role.USER).stream().map(UserDto::from).toList();
    }

    @Transactional
    public QrAccountResponse createQrUser(CreateUserRequest request) {
        String username = request.username().trim();
        if (users.existsByUsernameIgnoreCase(username)) {
            throw new ApiException(HttpStatus.CONFLICT, "Username '" + username + "' is already taken");
        }
        AppUser user = new AppUser();
        user.setUsername(username);
        user.setFullName(request.fullName().trim());
        user.setEmail(request.email() == null || request.email().isBlank() ? null : request.email().trim());
        user.setRole(Role.USER);
        user.setEnabled(true);

        String qrImage = issueNewQr(user);
        users.save(user);
        return new QrAccountResponse(UserDto.from(user), qrImage);
    }

    /** Issues a new QR code. The old QR stops working and existing sessions are logged out. */
    @Transactional
    public QrAccountResponse regenerateQr(Long id) {
        AppUser user = findQrUser(id);
        String qrImage = issueNewQr(user);
        user.revokeSessions();
        return new QrAccountResponse(UserDto.from(user), qrImage);
    }

    @Transactional
    public UserDto setEnabled(Long id, boolean enabled) {
        AppUser user = findQrUser(id);
        if (user.isEnabled() && !enabled) {
            user.revokeSessions();
        }
        user.setEnabled(enabled);
        return UserDto.from(user);
    }

    @Transactional
    public void delete(Long id) {
        users.delete(findQrUser(id));
    }

    private String issueNewQr(AppUser user) {
        String secret = qrCodeService.newSecret();
        user.setQrTokenHash(qrCodeService.hash(secret));
        user.setQrIssuedAt(Instant.now());
        return qrCodeService.toPngDataUrl(qrCodeService.toPayload(secret));
    }

    private AppUser findQrUser(Long id) {
        return users.findById(id)
                .filter(u -> u.getRole() == Role.USER)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
    }
}
