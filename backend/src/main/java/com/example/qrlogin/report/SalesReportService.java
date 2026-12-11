package com.example.qrlogin.report;

import com.example.qrlogin.common.ApiException;
import com.example.qrlogin.order.FoodOrder;
import com.example.qrlogin.order.FoodOrderRepository;
import com.example.qrlogin.order.OrderLine;
import com.example.qrlogin.order.PaymentMethod;
import com.example.qrlogin.order.PaymentStatus;
import com.example.qrlogin.report.SalesReportDto.ItemSalesDto;
import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Year;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class SalesReportService {

    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Yangon");

    private final FoodOrderRepository orders;

    public SalesReportService(FoodOrderRepository orders) {
        this.orders = orders;
    }

    public SalesReportDto getReport(SalesPeriod period, String value) {
        DateRange range = parseRange(period, value);
        List<FoodOrder> paidOrders = orders
                .findAllByPaymentStatusAndPaidAtGreaterThanEqualAndPaidAtLessThanOrderByPaidAtAsc(
                        PaymentStatus.PAID, range.from(), range.to());

        BigDecimal cashRevenue = BigDecimal.ZERO;
        BigDecimal kpayRevenue = BigDecimal.ZERO;
        long unitsSold = 0;
        Map<ItemKey, ItemAccumulator> itemSales = new LinkedHashMap<>();

        for (FoodOrder order : paidOrders) {
            if (order.getPaymentMethod() == PaymentMethod.CASH) {
                cashRevenue = cashRevenue.add(order.getTotal());
            } else {
                kpayRevenue = kpayRevenue.add(order.getTotal());
            }

            for (OrderLine line : order.getLines()) {
                ItemKey key = new ItemKey(line.getMenuItemId(), line.getName());
                ItemAccumulator item = itemSales.computeIfAbsent(key, ignored -> new ItemAccumulator());
                item.add(line, order.getPaymentMethod());
                unitsSold += line.getQuantity();
            }
        }

        List<ItemSalesDto> items = itemSales.entrySet().stream()
                .map(entry -> entry.getValue().toDto(entry.getKey()))
                .sorted(Comparator.comparing(ItemSalesDto::revenue).reversed()
                        .thenComparing(ItemSalesDto::name, String.CASE_INSENSITIVE_ORDER))
                .toList();

        return new SalesReportDto(period, range.value(), range.startDate(), range.endDate(),
                paidOrders.size(), unitsSold, cashRevenue.add(kpayRevenue), cashRevenue, kpayRevenue, items);
    }

    private static DateRange parseRange(SalesPeriod period, String value) {
        try {
            return switch (period) {
                case DAY -> {
                    LocalDate day = LocalDate.parse(value);
                    yield DateRange.of(day, day, value);
                }
                case MONTH -> {
                    YearMonth month = YearMonth.parse(value);
                    yield DateRange.of(month.atDay(1), month.atEndOfMonth(), value);
                }
                case YEAR -> {
                    Year year = Year.parse(value);
                    yield DateRange.of(year.atDay(1), year.atMonth(12).atEndOfMonth(), value);
                }
            };
        } catch (DateTimeException exception) {
            String expected = switch (period) {
                case DAY -> "yyyy-MM-dd";
                case MONTH -> "yyyy-MM";
                case YEAR -> "yyyy";
            };
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid report date. Use " + expected);
        }
    }

    private record DateRange(
            LocalDate startDate, LocalDate endDate, String value, Instant from, Instant to) {

        static DateRange of(LocalDate start, LocalDate end, String value) {
            return new DateRange(start, end, value,
                    start.atStartOfDay(BUSINESS_ZONE).toInstant(),
                    end.plusDays(1).atStartOfDay(BUSINESS_ZONE).toInstant());
        }
    }

    private record ItemKey(Long id, String name) {}

    private static final class ItemAccumulator {
        private long units;
        private BigDecimal revenue = BigDecimal.ZERO;
        private long cashUnits;
        private BigDecimal cashRevenue = BigDecimal.ZERO;
        private long kpayUnits;
        private BigDecimal kpayRevenue = BigDecimal.ZERO;

        void add(OrderLine line, PaymentMethod method) {
            units += line.getQuantity();
            revenue = revenue.add(line.getLineTotal());
            if (method == PaymentMethod.CASH) {
                cashUnits += line.getQuantity();
                cashRevenue = cashRevenue.add(line.getLineTotal());
            } else {
                kpayUnits += line.getQuantity();
                kpayRevenue = kpayRevenue.add(line.getLineTotal());
            }
        }

        ItemSalesDto toDto(ItemKey key) {
            return new ItemSalesDto(key.id(), key.name(), units, revenue,
                    cashUnits, cashRevenue, kpayUnits, kpayRevenue);
        }
    }
}
