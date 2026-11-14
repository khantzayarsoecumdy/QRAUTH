package com.example.qrlogin.menu;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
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

            @Size(max = 500, message = "Image URL must be at most 500 characters")
            @Pattern(regexp = "^(https?://\\S+)?$", message = "Image URL must start with http:// or https://")
            String imageUrl,

            /** Optional; defaults to true for new items and is left unchanged on update when omitted. */
            Boolean available) {}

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
            String imageUrl,
            boolean available) {

        public static ItemDto from(MenuItem i) {
            return new ItemDto(i.getId(), i.getCategory().getId(), i.getName(), i.getDescription(),
                    i.getPrice(), i.getImageUrl(), i.isAvailable());
        }
    }

    /** One category with its items, as returned by {@code GET /api/menu}. */
    public record MenuSectionDto(Long id, String name, int sortOrder, List<ItemDto> items) {}
}
