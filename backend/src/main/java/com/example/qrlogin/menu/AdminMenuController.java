package com.example.qrlogin.menu;

import com.example.qrlogin.menu.MenuDtos.AvailabilityRequest;
import com.example.qrlogin.menu.MenuDtos.CategoryDto;
import com.example.qrlogin.menu.MenuDtos.CategoryRequest;
import com.example.qrlogin.menu.MenuDtos.ItemDto;
import com.example.qrlogin.menu.MenuDtos.ItemRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Menu management. All endpoints require ROLE_SUPER_ADMIN (see SecurityConfig: /api/admin/**). */
@RestController
@RequestMapping("/api/admin/menu")
public class AdminMenuController {

    private final MenuService service;

    public AdminMenuController(MenuService service) {
        this.service = service;
    }

    @PostMapping("/categories")
    @ResponseStatus(HttpStatus.CREATED)
    public CategoryDto createCategory(@Valid @RequestBody CategoryRequest request) {
        return service.createCategory(request);
    }

    @PutMapping("/categories/{id}")
    public CategoryDto updateCategory(@PathVariable Long id, @Valid @RequestBody CategoryRequest request) {
        return service.updateCategory(id, request);
    }

    @DeleteMapping("/categories/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteCategory(@PathVariable Long id) {
        service.deleteCategory(id);
    }

    @PostMapping("/items")
    @ResponseStatus(HttpStatus.CREATED)
    public ItemDto createItem(@Valid @RequestBody ItemRequest request) {
        return service.createItem(request);
    }

    @PutMapping("/items/{id}")
    public ItemDto updateItem(@PathVariable Long id, @Valid @RequestBody ItemRequest request) {
        return service.updateItem(id, request);
    }

    @PatchMapping("/items/{id}/availability")
    public ItemDto setAvailability(@PathVariable Long id, @Valid @RequestBody AvailabilityRequest request) {
        return service.setAvailable(id, request.available());
    }

    @DeleteMapping("/items/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteItem(@PathVariable Long id) {
        service.deleteItem(id);
    }
}
