package com.example.qrlogin.menu;

import com.example.qrlogin.common.ApiException;
import com.example.qrlogin.menu.MenuDtos.CategoryDto;
import com.example.qrlogin.menu.MenuDtos.CategoryRequest;
import com.example.qrlogin.menu.MenuDtos.ItemDto;
import com.example.qrlogin.menu.MenuDtos.ItemRequest;
import com.example.qrlogin.menu.MenuDtos.OptionGroupRequest;
import com.example.qrlogin.menu.MenuDtos.OptionRequest;
import com.example.qrlogin.menu.MenuDtos.MenuSectionDto;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Set;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MenuService {

    private final MenuCategoryRepository categories;
    private final MenuItemRepository items;
    private final MenuImageService images;
    private final ZoneId discountZone;

    public MenuService(
            MenuCategoryRepository categories,
            MenuItemRepository items,
            MenuImageService images,
            @Value("${app.menu.discount-zone:Asia/Yangon}") String discountZone) {
        this.categories = categories;
        this.items = items;
        this.images = images;
        this.discountZone = ZoneId.of(discountZone);
    }

    /** The whole menu, including sold-out items (customers see them greyed out). */
    @Transactional(readOnly = true)
    public List<MenuSectionDto> getMenu() {
        return getMenu(false);
    }

    @Transactional(readOnly = true)
    public List<MenuSectionDto> getAdminMenu() {
        return getMenu(true);
    }

    private List<MenuSectionDto> getMenu(boolean includeInactive) {
        List<MenuCategory> sorted = categories.findAllByOrderBySortOrderAscNameAsc();
        Instant now = Instant.now();
        Map<Long, List<ItemDto>> itemsByCategory = items.findAllByOrderByNameAsc().stream()
                .map(item -> ItemDto.from(item, now, discountZone, includeInactive))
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
    public ItemDto createItem(ItemRequest request, MultipartFile image) {
        MenuItem item = new MenuItem();
        String storedImage = storeImage(image);
        try {
            apply(item, request, storedImage);
            MenuItem saved = items.save(item);
            return toDto(saved);
        } catch (RuntimeException e) {
            images.delete(storedImage);
            throw e;
        }
    }

    @Transactional
    public ItemDto updateItem(Long id, ItemRequest request, MultipartFile image) {
        MenuItem item = findItem(id);
        String oldImage = item.getImageUrl();
        String storedImage = storeImage(image);
        try {
            apply(item, request, storedImage);
            ItemDto updated = toDto(item);
            if (!java.util.Objects.equals(oldImage, item.getImageUrl())) {
                deleteImageAfterCommit(oldImage);
            }
            return updated;
        } catch (RuntimeException e) {
            images.delete(storedImage);
            throw e;
        }
    }

    @Transactional
    public ItemDto setAvailable(Long id, boolean available) {
        MenuItem item = findItem(id);
        item.setAvailable(available);
        return toDto(item);
    }

    /** Past orders keep their own copy of the item's name and price, so deleting is safe. */
    @Transactional
    public void deleteItem(Long id) {
        MenuItem item = findItem(id);
        items.delete(item);
        deleteImageAfterCommit(item.getImageUrl());
    }

    private void apply(MenuItem item, ItemRequest request, String storedImage) {
        MenuCategory category = categories.findById(request.categoryId())
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "That category does not exist"));
        item.setCategory(category);
        item.setName(request.name().trim());
        item.setDescription(blankToNull(request.description()));
        item.setPrice(request.price().setScale(2, RoundingMode.HALF_UP));
        item.setImageUrl(storedImage != null ? storedImage : blankToNull(request.imageUrl()));
        applyDiscount(item, request);
        if (request.optionGroups() != null) {
            applyOptionGroups(item, request.optionGroups());
        }
        if (request.available() != null) {
            item.setAvailable(request.available());
        }
    }

    private void applyOptionGroups(MenuItem item, List<OptionGroupRequest> requests) {
        Set<Long> retainedGroupIds = new HashSet<>();
        List<ProductOptionGroup> updatedGroups = new ArrayList<>();
        for (int groupIndex = 0; groupIndex < requests.size(); groupIndex++) {
            OptionGroupRequest request = requests.get(groupIndex);
            ProductOptionGroup group = request.id() == null ? new ProductOptionGroup()
                    : item.getOptionGroups().stream().filter(existing -> existing.getId().equals(request.id()))
                            .findFirst().orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST,
                                    "An option group does not belong to this product"));
            if (group.getId() != null && !retainedGroupIds.add(group.getId())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "An option group was submitted more than once");
            }
            OptionSelectionType type = request.selectionType();
            int minimum = request.minSelections() != null ? request.minSelections()
                    : Boolean.TRUE.equals(request.required()) ? 1 : group.getMinSelections();
            boolean required = Boolean.TRUE.equals(request.required()) || minimum > 0;
            if (required && minimum < 1) minimum = 1;
            Integer maximum = request.maxSelections();
            if ((maximum != null && maximum < minimum)
                    || (type == OptionSelectionType.SINGLE && maximum != null && maximum > 1)
                    || (type == OptionSelectionType.SINGLE && minimum > 1)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Selection limits are invalid for option group '" + request.name() + "'");
            }
            group.setMenuItem(item);
            group.setName(request.name().trim());
            group.setSelectionType(type);
            group.setRequired(required);
            group.setMinSelections(minimum);
            group.setMaxSelections(maximum);
            group.setDisplayOrder(request.displayOrder() != null ? request.displayOrder() : groupIndex);
            group.setActive(request.active() == null ? request.id() == null || group.isActive() : request.active());
            applyOptions(group, request.options() == null ? List.of() : request.options());
            long availableOptions = group.getOptions().stream().filter(ProductOption::isAvailable).count();
            if (group.isActive() && availableOptions < group.getMinSelections()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Add enough available options to '" + group.getName() + "' to meet its minimum");
            }
            updatedGroups.add(group);
        }
        item.getOptionGroups().removeIf(group -> group.getId() == null || !retainedGroupIds.contains(group.getId()));
        for (ProductOptionGroup group : updatedGroups) {
            if (!item.getOptionGroups().contains(group)) item.getOptionGroups().add(group);
        }
    }

    private void applyOptions(ProductOptionGroup group, List<OptionRequest> requests) {
        Set<Long> retainedIds = new HashSet<>();
        Set<String> names = new HashSet<>();
        List<ProductOption> updated = new ArrayList<>();
        int defaults = 0;
        for (int index = 0; index < requests.size(); index++) {
            OptionRequest request = requests.get(index);
            String name = request.name().trim();
            if (!names.add(name.toLowerCase(java.util.Locale.ROOT))) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Option names must be unique within a group");
            }
            ProductOption option = request.id() == null ? new ProductOption()
                    : group.getOptions().stream().filter(existing -> existing.getId().equals(request.id()))
                            .findFirst().orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST,
                                    "An option does not belong to this group"));
            if (option.getId() != null && !retainedIds.add(option.getId())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "An option was submitted more than once");
            }
            option.setGroup(group);
            option.setName(name);
            option.setAdditionalPrice(request.additionalPrice().setScale(2, RoundingMode.HALF_UP));
            option.setAvailable(request.available() == null || request.available());
            option.setDefaultSelected(Boolean.TRUE.equals(request.defaultSelected()));
            option.setDisplayOrder(request.displayOrder() != null ? request.displayOrder() : index);
            if (option.isDefaultSelected()) defaults++;
            updated.add(option);
        }
        if ((group.getMaxSelections() != null && defaults > group.getMaxSelections())
                || (group.getSelectionType() == OptionSelectionType.SINGLE && defaults > 1)
                || requests.stream().anyMatch(request -> Boolean.TRUE.equals(request.defaultSelected())
                        && Boolean.FALSE.equals(request.available()))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Default selections exceed the maximum for '" + group.getName() + "'");
        }
        group.getOptions().removeIf(option -> option.getId() == null || !retainedIds.contains(option.getId()));
        for (ProductOption option : updated) {
            if (!group.getOptions().contains(option)) group.getOptions().add(option);
        }
    }

    private void applyDiscount(MenuItem item, ItemRequest request) {
        Integer requestedPercent = request.discountPercent();
        if (requestedPercent == null && request.discountStartsAt() == null && request.discountEndsAt() == null) {
            return;
        }
        int percent = requestedPercent == null ? item.getDiscountPercent() : requestedPercent;
        if (percent == 0) {
            item.setDiscountPercent(0);
            item.setDiscountStartsAt(null);
            item.setDiscountEndsAt(null);
            return;
        }

        Instant start = request.discountStartsAt() == null
                ? item.getDiscountStartsAt()
                : request.discountStartsAt().atZone(discountZone).toInstant();
        Instant end = request.discountEndsAt() == null
                ? item.getDiscountEndsAt()
                : request.discountEndsAt().atZone(discountZone).toInstant();
        if (start == null || end == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Set both the discount start and end times");
        }
        if (!start.isBefore(end)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Discount end time must be after its start time");
        }
        item.setDiscountPercent(percent);
        item.setDiscountStartsAt(start);
        item.setDiscountEndsAt(end);
    }

    private ItemDto toDto(MenuItem item) {
        return ItemDto.from(item, Instant.now(), discountZone);
    }

    private String storeImage(MultipartFile image) {
        if (image == null || image.isEmpty()) {
            return null;
        }
        return images.store(image);
    }

    private void deleteImageAfterCommit(String imageUrl) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    images.delete(imageUrl);
                }
            });
        } else {
            images.delete(imageUrl);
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
