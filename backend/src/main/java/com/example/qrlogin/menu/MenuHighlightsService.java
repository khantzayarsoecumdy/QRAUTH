package com.example.qrlogin.menu;

import com.example.qrlogin.menu.MenuDtos.ItemDto;
import com.example.qrlogin.order.FoodOrder;
import com.example.qrlogin.order.FoodOrderRepository;
import com.example.qrlogin.report.SalesPeriod;
import com.example.qrlogin.report.SalesReportDto.ItemSalesDto;
import com.example.qrlogin.report.SalesReportService;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MenuHighlightsService {

    private static final int TOP_SALES_LIMIT = 3;
    private static final int REVIEW_LIMIT = 6;
    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Yangon");

    private final FoodOrderRepository orders;
    private final MenuService menuService;
    private final SalesReportService salesReportService;

    public MenuHighlightsService(FoodOrderRepository orders, MenuService menuService, SalesReportService salesReportService) {
        this.orders = orders;
        this.menuService = menuService;
        this.salesReportService = salesReportService;
    }

    @Transactional(readOnly = true)
    public MenuHighlightsDto getHighlights() {
        Map<Long, ItemDto> currentItems = menuService.getMenu().stream()
                .flatMap(section -> section.items().stream())
                .collect(Collectors.toMap(ItemDto::id, item -> item));

        String currentMonth = YearMonth.now(BUSINESS_ZONE).toString();
        List<MenuHighlightsDto.TopSaleDto> topSales = salesReportService.getReport(SalesPeriod.MONTH, currentMonth)
                .items().stream()
                .filter(item -> item.menuItemId() != null && currentItems.containsKey(item.menuItemId()))
                .sorted(Comparator.comparingLong(ItemSalesDto::unitsSold).reversed()
                        .thenComparing(ItemSalesDto::revenue, Comparator.reverseOrder())
                        .thenComparing(ItemSalesDto::name, String.CASE_INSENSITIVE_ORDER))
                .limit(TOP_SALES_LIMIT)
                .map(sale -> {
                    ItemDto item = currentItems.get(sale.menuItemId());
                    return new MenuHighlightsDto.TopSaleDto(item.id(), item.name(), item.imageUrl(),
                            item.finalPrice(), item.available(), sale.unitsSold());
                })
                .toList();

        List<FoodOrder> ratedOrders = orders.findAllByCustomerRatingIsNotNullOrderByUpdatedAtDesc();
        long ratingCount = ratedOrders.size();
        double averageRating = ratingCount == 0 ? 0 : Math.round(ratedOrders.stream()
                .mapToInt(FoodOrder::getCustomerRating)
                .average().orElse(0) * 10.0) / 10.0;
        List<MenuHighlightsDto.ReviewDto> reviews = ratedOrders.stream()
                .filter(order -> order.getCustomerFeedback() != null && !order.getCustomerFeedback().isBlank())
                .limit(REVIEW_LIMIT)
                .map(order -> new MenuHighlightsDto.ReviewDto(order.getCustomerRating(),
                        order.getCustomerFeedback(), order.getUpdatedAt()))
                .toList();

        return new MenuHighlightsDto(topSales, averageRating, ratingCount, reviews);
    }
}
