package com.example.qrlogin.advertisement;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class AdvertisementDtos {

    private AdvertisementDtos() {}

    public record AdvertisementDto(
            Long id,
            String title,
            String caption,
            String linkUrl,
            Long menuItemId,
            String imageUrl,
            boolean active,
            Instant createdAt) {

        static AdvertisementDto from(Advertisement advertisement) {
            return new AdvertisementDto(advertisement.getId(), advertisement.getTitle(),
                    advertisement.getCaption(), advertisement.getLinkUrl(), advertisement.getMenuItemId(), advertisement.getImageUrl(),
                    advertisement.isActive(), advertisement.getCreatedAt());
        }
    }

    public record AdvertisementRequest(
            @NotBlank(message = "Title is required")
            @Size(max = 100, message = "Title must be at most {max} characters")
            String title,

            @Size(max = 300, message = "Caption must be at most {max} characters")
            String caption,

            @Size(max = 500, message = "Link must be at most {max} characters")
            String linkUrl,

            Long menuItemId) {}

    public record ActiveRequest(@NotNull(message = "active is required") Boolean active) {}
}
