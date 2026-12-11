package com.example.qrlogin.advertisement;

import com.example.qrlogin.advertisement.AdvertisementDtos.AdvertisementDto;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/advertisements")
public class AdvertisementController {

    private final AdvertisementService service;

    public AdvertisementController(AdvertisementService service) {
        this.service = service;
    }

    @GetMapping
    public List<AdvertisementDto> listActive() {
        return service.listActive();
    }
}
