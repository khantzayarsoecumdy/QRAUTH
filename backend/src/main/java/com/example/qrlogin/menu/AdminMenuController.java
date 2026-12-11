package com.example.qrlogin.menu;

import com.example.qrlogin.menu.MenuDtos.AvailabilityRequest;
import com.example.qrlogin.menu.MenuDtos.CategoryDto;
import com.example.qrlogin.menu.MenuDtos.CategoryRequest;
import com.example.qrlogin.menu.MenuDtos.ItemDto;
import com.example.qrlogin.menu.MenuDtos.ItemRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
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
@PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERMISSION_MENU')")
@RequestMapping("/api/admin/menu")
public class AdminMenuController {

    private final MenuService service;

    public AdminMenuController(MenuService service) {
        this.service = service;
    }

    @GetMapping
    public java.util.List<MenuDtos.MenuSectionDto> catalog() {
        return service.getAdminMenu();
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

    @PostMapping(value = "/items", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ItemDto createItem(@Valid @RequestBody ItemRequest request) {
        return service.createItem(request, null);
    }

    @PostMapping(value = "/items", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ItemDto createItemWithImage(
            @Valid @RequestPart("item") ItemRequest request,
            @RequestPart(value = "image", required = false) MultipartFile image) {
        return service.createItem(request, image);
    }

    @PutMapping(value = "/items/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ItemDto updateItem(@PathVariable Long id, @Valid @RequestBody ItemRequest request) {
        return service.updateItem(id, request, null);
    }

    @PutMapping(value = "/items/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ItemDto updateItemWithImage(
            @PathVariable Long id,
            @Valid @RequestPart("item") ItemRequest request,
            @RequestPart(value = "image", required = false) MultipartFile image) {
        return service.updateItem(id, request, image);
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
