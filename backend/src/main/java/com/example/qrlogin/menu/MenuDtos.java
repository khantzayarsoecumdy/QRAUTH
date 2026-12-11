package com.example.qrlogin.menu;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

public final class MenuDtos {

    private MenuDtos() {}

    public record CategoryRequest(
            @NotBlank(message = "Category name is required")
            @Size(max = 60, message = "Category name must be at most 60 characters")
            String name,

            /** Optional; new categories go to the end when omitted. */
            @Min(value = 0, message = "Position must be 0 or more")
            @Max(value = 9999, message = "Position must be at most 9999")
            Integer sortOrder) {}

    public record ItemRequest(
            @NotNull(message = "Choose a category")
            Long categoryId,

            @NotBlank(message = "Item name is required")
            @Size(max = 100, message = "Item name must be at most 100 characters")
            String name,

            @Size(max = 500, message = "Description must be at most 500 characters")
            String description,

            @NotNull(message = "Price is required")
            @DecimalMin(value = "0.00", message = "Price cannot be negative")
            @Digits(integer = 6, fraction = 2, message = "Price can have at most 6 digits and 2 decimals")
            BigDecimal price,

            @Min(value = 0, message = "Discount cannot be negative")
            @Max(value = 100, message = "Discount cannot exceed 100 percent")
            Integer discountPercent,

            LocalDateTime discountStartsAt,

            LocalDateTime discountEndsAt,

            @Size(max = 500, message = "Image URL must be at most 500 characters")
            @Pattern(regexp = "^(https?://\\S+|/api/menu/images/[0-9a-f-]{36}\\.png)?$",
                    message = "Image URL must be a URL or an uploaded menu image")
            String imageUrl,

            /** Optional; defaults to true for new items and is left unchanged on update when omitted. */
            Boolean available,

            @Size(max = 50, message = "A product can have at most 50 option groups")
            List<@Valid @NotNull OptionGroupRequest> optionGroups) {}

    public record OptionGroupRequest(
            Long id,
            @NotBlank(message = "Option group name is required") @Size(max = 100) String name,
            @NotNull(message = "Choose a selection type") OptionSelectionType selectionType,
            Boolean required,
            @Min(value = 0, message = "Minimum selections cannot be negative") Integer minSelections,
            @Min(value = 1, message = "Maximum selections must be at least 1") Integer maxSelections,
            @Min(value = 0, message = "Display order cannot be negative") Integer displayOrder,
            Boolean active,
            @Size(max = 50, message = "A group can have at most 50 options")
            List<@Valid @NotNull OptionRequest> options) {}

    public record OptionRequest(
            Long id,
            @NotBlank(message = "Option name is required") @Size(max = 100) String name,
            @NotNull(message = "Option price is required") @DecimalMin(value = "0.00")
            @Digits(integer = 6, fraction = 2) java.math.BigDecimal additionalPrice,
            Boolean available,
            Boolean defaultSelected,
            @Min(value = 0, message = "Display order cannot be negative") Integer displayOrder) {}

    public record AvailabilityRequest(@NotNull(message = "available is required") Boolean available) {}

    public record CategoryDto(Long id, String name, int sortOrder) {

        public static CategoryDto from(MenuCategory c) {
            return new CategoryDto(c.getId(), c.getName(), c.getSortOrder());
        }
    }

    public record ItemDto(
            Long id,
            Long categoryId,
            String name,
            String description,
            BigDecimal price,
            int discountPercent,
            LocalDateTime discountStartsAt,
            LocalDateTime discountEndsAt,
            boolean discountActive,
            BigDecimal finalPrice,
            String imageUrl,
            boolean available,
            List<OptionGroupDto> optionGroups) {

        public static ItemDto from(MenuItem i, Instant now, ZoneId discountZone) {
            return from(i, now, discountZone, false);
        }

        public static ItemDto from(MenuItem i, Instant now, ZoneId discountZone, boolean includeInactive) {
            return new ItemDto(i.getId(), i.getCategory().getId(), i.getName(), i.getDescription(),
                    i.getPrice(), i.getDiscountPercent(),
                    localTime(i.getDiscountStartsAt(), discountZone),
                    localTime(i.getDiscountEndsAt(), discountZone),
                    i.isDiscountActive(now), i.getFinalPrice(now), i.getImageUrl(), i.isAvailable(),
                    i.getOptionGroups().stream().filter(g -> includeInactive || g.isActive())
                            .sorted(java.util.Comparator.comparingInt(ProductOptionGroup::getDisplayOrder).thenComparing(g -> g.getId() == null ? 0L : g.getId()))
                            .map(g -> OptionGroupDto.from(g, includeInactive)).toList());
        }

        private static LocalDateTime localTime(Instant value, ZoneId zone) {
            return value == null ? null : LocalDateTime.ofInstant(value, zone);
        }
    }

    public record OptionGroupDto(Long id, String name, OptionSelectionType selectionType, boolean required,
            int minSelections, Integer maxSelections, int displayOrder, boolean active,
            List<OptionDto> options) {
        static OptionGroupDto from(ProductOptionGroup group, boolean includeInactive) {
            return new OptionGroupDto(group.getId(), group.getName(), group.getSelectionType(), group.isRequired(),
                    group.getMinSelections(), group.getMaxSelections(), group.getDisplayOrder(), group.isActive(),
                    group.getOptions().stream().filter(o -> includeInactive || o.isAvailable())
                            .sorted(java.util.Comparator.comparingInt(ProductOption::getDisplayOrder).thenComparing(o -> o.getId() == null ? 0L : o.getId()))
                            .map(OptionDto::from).toList());
        }
    }

    public record OptionDto(Long id, String name, java.math.BigDecimal additionalPrice, boolean available,
            boolean defaultSelected, int displayOrder) {
        static OptionDto from(ProductOption option) {
            return new OptionDto(option.getId(), option.getName(), option.getAdditionalPrice(), option.isAvailable(),
                    option.isDefaultSelected(), option.getDisplayOrder());
        }
    }

    /** One category with its items, as returned by {@code GET /api/menu}. */
    public record MenuSectionDto(Long id, String name, int sortOrder, List<ItemDto> items) {}
}
