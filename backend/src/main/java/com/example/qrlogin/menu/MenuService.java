package com.example.qrlogin.menu;

import com.example.qrlogin.common.ApiException;
import com.example.qrlogin.menu.MenuDtos.CategoryDto;
import com.example.qrlogin.menu.MenuDtos.CategoryRequest;
import com.example.qrlogin.menu.MenuDtos.ItemDto;
import com.example.qrlogin.menu.MenuDtos.ItemRequest;
import com.example.qrlogin.menu.MenuDtos.MenuSectionDto;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MenuService {

    private final MenuCategoryRepository categories;
    private final MenuItemRepository items;

    public MenuService(MenuCategoryRepository categories, MenuItemRepository items) {
        this.categories = categories;
        this.items = items;
    }

    /** The whole menu, including sold-out items (customers see them greyed out). */
    @Transactional(readOnly = true)
    public List<MenuSectionDto> getMenu() {
        List<MenuCategory> sorted = categories.findAllByOrderBySortOrderAscNameAsc();
        Map<Long, List<ItemDto>> itemsByCategory = items.findAllByOrderByNameAsc().stream()
                .map(ItemDto::from)
                .collect(Collectors.groupingBy(ItemDto::categoryId));
        return sorted.stream()
                .map(c -> new MenuSectionDto(c.getId(), c.getName(), c.getSortOrder(),
                        itemsByCategory.getOrDefault(c.getId(), List.of())))
                .toList();
    }

    @Transactional
    public CategoryDto createCategory(CategoryRequest request) {
        String name = request.name().trim();
        ensureCategoryNameFree(name, null);
        MenuCategory category = new MenuCategory();
        category.setName(name);
        category.setSortOrder(request.sortOrder() != null ? request.sortOrder() : (int) categories.count());
        return CategoryDto.from(categories.save(category));
    }

    @Transactional
    public CategoryDto updateCategory(Long id, CategoryRequest request) {
        MenuCategory category = findCategory(id);
        String name = request.name().trim();
        ensureCategoryNameFree(name, id);
        category.setName(name);
        if (request.sortOrder() != null) {
            category.setSortOrder(request.sortOrder());
        }
        return CategoryDto.from(category);
    }

    @Transactional
    public void deleteCategory(Long id) {
        MenuCategory category = findCategory(id);
        if (items.existsByCategoryId(id)) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Move or delete the items in '" + category.getName() + "' before deleting it");
        }
        categories.delete(category);
    }

    @Transactional
    public ItemDto createItem(ItemRequest request) {
        MenuItem item = new MenuItem();
        apply(item, request);
        return ItemDto.from(items.save(item));
    }

    @Transactional
    public ItemDto updateItem(Long id, ItemRequest request) {
        MenuItem item = findItem(id);
        apply(item, request);
        return ItemDto.from(item);
    }

    @Transactional
    public ItemDto setAvailable(Long id, boolean available) {
        MenuItem item = findItem(id);
        item.setAvailable(available);
        return ItemDto.from(item);
    }

    /** Past orders keep their own copy of the item's name and price, so deleting is safe. */
    @Transactional
    public void deleteItem(Long id) {
        items.delete(findItem(id));
    }

    private void apply(MenuItem item, ItemRequest request) {
        MenuCategory category = categories.findById(request.categoryId())
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "That category does not exist"));
        item.setCategory(category);
        item.setName(request.name().trim());
        item.setDescription(blankToNull(request.description()));
        item.setPrice(request.price().setScale(2, RoundingMode.HALF_UP));
        item.setImageUrl(blankToNull(request.imageUrl()));
        if (request.available() != null) {
            item.setAvailable(request.available());
        }
    }

    private void ensureCategoryNameFree(String name, Long exceptId) {
        categories.findByNameIgnoreCase(name)
                .filter(existing -> !existing.getId().equals(exceptId))
                .ifPresent(existing -> {
                    throw new ApiException(HttpStatus.CONFLICT, "A category named '" + name + "' already exists");
                });
    }

    private MenuCategory findCategory(Long id) {
        return categories.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Category not found"));
    }

    private MenuItem findItem(Long id) {
        return items.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Menu item not found"));
    }

    static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
