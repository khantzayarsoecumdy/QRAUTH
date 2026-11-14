package com.example.qrlogin.menu;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MenuCategoryRepository extends JpaRepository<MenuCategory, Long> {

    List<MenuCategory> findAllByOrderBySortOrderAscNameAsc();

    Optional<MenuCategory> findByNameIgnoreCase(String name);
}
