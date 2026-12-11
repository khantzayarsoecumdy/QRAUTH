package com.example.qrlogin.admin;

import com.example.qrlogin.admin.AdminDtos.CreateAdminRequest;
import com.example.qrlogin.admin.AdminDtos.UpdateAdminPermissionsRequest;
import com.example.qrlogin.admin.AdminDtos.UpdateStatusRequest;
import com.example.qrlogin.security.JwtService;
import com.example.qrlogin.user.UserDto;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Admin-account lifecycle endpoints; SecurityConfig restricts this route to super admins. */
@RestController
@RequestMapping("/api/admin/admins")
public class AdminAccountController {

    private final AdminAccountService service;

    public AdminAccountController(AdminAccountService service) {
        this.service = service;
    }

    @GetMapping
    public List<UserDto> list() {
        return service.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserDto create(@Valid @RequestBody CreateAdminRequest request) {
        return service.create(request);
    }

    @PatchMapping("/{id}/permissions")
    public UserDto updatePermissions(
            @PathVariable Long id,
            @Valid @RequestBody UpdateAdminPermissionsRequest request) {
        return service.updatePermissions(id, request);
    }

    @PatchMapping("/{id}/status")
    public UserDto updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateStatusRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        return service.setEnabled(id, request.enabled(), JwtService.userId(jwt));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
        service.delete(id, JwtService.userId(jwt));
    }
}
