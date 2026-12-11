package com.example.qrlogin.advertisement;

import com.example.qrlogin.advertisement.AdvertisementDtos.ActiveRequest;
import com.example.qrlogin.advertisement.AdvertisementDtos.AdvertisementDto;
import com.example.qrlogin.advertisement.AdvertisementDtos.AdvertisementRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERMISSION_MENU')")
@RequestMapping("/api/admin/advertisements")
public class AdminAdvertisementController {

    private final AdvertisementService service;

    public AdminAdvertisementController(AdvertisementService service) {
        this.service = service;
    }

    @GetMapping
    public List<AdvertisementDto> listAll() {
        return service.listAll();
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public AdvertisementDto create(
            @Valid @RequestPart("advertisement") AdvertisementRequest request,
            @RequestPart("image") MultipartFile image) {
        return service.create(request, image);
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public AdvertisementDto update(
            @PathVariable Long id,
            @Valid @RequestPart("advertisement") AdvertisementRequest request,
            @RequestPart(value = "image", required = false) MultipartFile image) {
        return service.update(id, request, image);
    }

    @PatchMapping("/{id}/active")
    public AdvertisementDto setActive(@PathVariable Long id, @Valid @RequestBody ActiveRequest request) {
        return service.setActive(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        service.delete(id);
    }
}
