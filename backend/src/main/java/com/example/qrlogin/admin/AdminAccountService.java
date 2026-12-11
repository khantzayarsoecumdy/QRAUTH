package com.example.qrlogin.admin;

import com.example.qrlogin.admin.AdminDtos.CreateAdminRequest;
import com.example.qrlogin.admin.AdminDtos.UpdateAdminPermissionsRequest;
import com.example.qrlogin.common.ApiException;
import com.example.qrlogin.user.AdminPermission;
import com.example.qrlogin.user.AppUser;
import com.example.qrlogin.user.AppUserRepository;
import com.example.qrlogin.user.Role;
import com.example.qrlogin.user.UserDto;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminAccountService {

    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;

    public AdminAccountService(AppUserRepository users, PasswordEncoder passwordEncoder) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public List<UserDto> list() {
        return users.findAllByRoleOrderByCreatedAtDesc(Role.ADMIN).stream().map(UserDto::from).toList();
    }

    @Transactional
    public UserDto create(CreateAdminRequest request) {
        String username = request.username().trim();
        if (users.existsByUsernameIgnoreCase(username)) {
            throw new ApiException(HttpStatus.CONFLICT, "Username '" + username + "' is already taken");
        }
        Set<AdminPermission> permissions = validatePermissions(request.permissions());
        AppUser admin = new AppUser();
        admin.setUsername(username);
        admin.setFullName(request.fullName().trim());
        admin.setEmail(request.email() == null || request.email().isBlank() ? null : request.email().trim());
        admin.setPasswordHash(passwordEncoder.encode(request.password()));
        admin.setRole(Role.ADMIN);
        admin.setPermissions(permissions);
        admin.setEnabled(true);
        return UserDto.from(users.save(admin));
    }

    @Transactional
    public UserDto updatePermissions(Long id, UpdateAdminPermissionsRequest request) {
        AppUser admin = findAdmin(id);
        Set<AdminPermission> permissions = validatePermissions(request.permissions());
        if (!new HashSet<>(admin.getPermissions()).equals(permissions)) {
            admin.setPermissions(permissions);
            admin.revokeSessions();
        }
        return UserDto.from(admin);
    }

    @Transactional
    public UserDto setEnabled(Long id, boolean enabled, Long actingAdminId) {
        AppUser admin = findAdmin(id);
        if (admin.getId().equals(actingAdminId) && !enabled) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You cannot disable your own admin account");
        }
        if (admin.isEnabled() && !enabled) {
            admin.revokeSessions();
        }
        admin.setEnabled(enabled);
        return UserDto.from(admin);
    }

    @Transactional
    public void delete(Long id, Long actingAdminId) {
        AppUser admin = findAdmin(id);
        if (admin.getId().equals(actingAdminId)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You cannot delete your own admin account");
        }
        users.delete(admin);
    }

    private AppUser findAdmin(Long id) {
        return users.findById(id)
                .filter(user -> user.getRole() == Role.ADMIN)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Admin account not found"));
    }

    private Set<AdminPermission> validatePermissions(Set<AdminPermission> permissions) {
        Set<AdminPermission> result = new HashSet<>(permissions);
        if (result.contains(AdminPermission.DELETE_HISTORY)
                && !result.contains(AdminPermission.ORDER_HISTORY)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Deleting order history requires order history access");
        }
        if (result.contains(AdminPermission.ORDER_VISIBILITY)
                && !result.contains(AdminPermission.ORDER_HISTORY)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Changing order visibility requires order history access");
        }
        return result;
    }
}
