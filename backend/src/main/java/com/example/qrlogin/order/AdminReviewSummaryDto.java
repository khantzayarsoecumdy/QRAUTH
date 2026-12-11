package com.example.qrlogin.order;

import java.time.Instant;
import java.util.List;

public record AdminReviewSummaryDto(
        double averageRating,
        long ratingCount,
        long reviewCount,
        List<RatingBandDto> ratingDistribution,
        List<CustomerReviewDto> recentReviews) {

    public record RatingBandDto(int rating, long count) {}

    public record CustomerReviewDto(Long orderId, String customerName, int rating,
            String feedback, Instant updatedAt) {}
}
