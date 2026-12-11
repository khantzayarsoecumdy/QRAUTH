package com.example.qrlogin.order;

import com.example.qrlogin.order.AdminReviewSummaryDto.CustomerReviewDto;
import com.example.qrlogin.order.AdminReviewSummaryDto.RatingBandDto;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminReviewService {

    private static final int RECENT_REVIEW_LIMIT = 20;

    private final FoodOrderRepository orders;

    public AdminReviewService(FoodOrderRepository orders) {
        this.orders = orders;
    }

    @Transactional(readOnly = true)
    public AdminReviewSummaryDto getSummary() {
        List<FoodOrder> ratedOrders = orders.findAllByCustomerRatingIsNotNullOrderByUpdatedAtDesc();
        long ratingCount = ratedOrders.size();
        double averageRating = ratingCount == 0 ? 0 : Math.round(ratedOrders.stream()
                .mapToInt(FoodOrder::getCustomerRating)
                .average().orElse(0) * 10.0) / 10.0;
        long reviewCount = ratedOrders.stream()
                .filter(order -> order.getCustomerFeedback() != null && !order.getCustomerFeedback().isBlank())
                .count();

        Map<Integer, Long> countsByRating = ratedOrders.stream()
                .collect(Collectors.groupingBy(FoodOrder::getCustomerRating, Collectors.counting()));
        List<RatingBandDto> distribution = java.util.stream.IntStream.rangeClosed(1, 5).boxed()
                .sorted(Comparator.reverseOrder())
                .map(rating -> new RatingBandDto(rating, countsByRating.getOrDefault(rating, 0L)))
                .toList();
        List<CustomerReviewDto> recentReviews = ratedOrders.stream()
                .limit(RECENT_REVIEW_LIMIT)
                .map(order -> new CustomerReviewDto(order.getId(), order.getCustomerName(),
                        order.getCustomerRating(), order.getCustomerFeedback(), order.getUpdatedAt()))
                .toList();

        return new AdminReviewSummaryDto(averageRating, ratingCount, reviewCount, distribution, recentReviews);
    }
}
