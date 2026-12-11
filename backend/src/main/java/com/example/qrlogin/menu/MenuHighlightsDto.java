package com.example.qrlogin.menu;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record MenuHighlightsDto(
        List<TopSaleDto> topSales,
        double averageRating,
        long ratingCount,
        List<ReviewDto> reviews) {

    public record TopSaleDto(Long menuItemId, String name, String imageUrl, BigDecimal price,
            boolean available, long unitsSold) {}

    public record ReviewDto(int rating, String feedback, Instant createdAt) {}
}
