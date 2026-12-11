package com.example.qrlogin.admin;

import com.example.qrlogin.admin.AdminDtos.CreateUserRequest;
import com.example.qrlogin.admin.AdminDtos.QrAccountResponse;
import com.example.qrlogin.admin.AdminDtos.UpdateStatusRequest;
import com.example.qrlogin.user.UserDto;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** All endpoints require ROLE_SUPER_ADMIN (see SecurityConfig). */
@RestController
@PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERMISSION_CUSTOMER_ACCOUNTS')")
@RequestMapping("/api/admin/users")
public class AdminUserController {

    private final AdminUserService service;

    public AdminUserController(AdminUserService service) {
        this.service = service;
    }

    @GetMapping
    public List<UserDto> list() {
        return service.listQrUsers();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public QrAccountResponse create(@Valid @RequestBody CreateUserRequest request) {
        return service.createQrUser(request);
    }

    @PostMapping("/{id}/regenerate-qr")
    public QrAccountResponse regenerateQr(@PathVariable Long id) {
        return service.regenerateQr(id);
    }

    @PatchMapping("/{id}/status")
    public UserDto updateStatus(@PathVariable Long id, @Valid @RequestBody UpdateStatusRequest request) {
        return service.setEnabled(id, request.enabled());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        service.delete(id);
    }
}
