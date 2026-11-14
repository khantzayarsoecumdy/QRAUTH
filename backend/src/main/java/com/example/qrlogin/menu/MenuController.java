package com.example.qrlogin.menu;

import com.example.qrlogin.menu.MenuDtos.MenuSectionDto;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Read-only menu for any signed-in user. */
@RestController
@RequestMapping("/api/menu")
public class MenuController {

    private final MenuService service;

    public MenuController(MenuService service) {
        this.service = service;
    }

    @GetMapping
    public List<MenuSectionDto> menu() {
        return service.getMenu();
    }
}
