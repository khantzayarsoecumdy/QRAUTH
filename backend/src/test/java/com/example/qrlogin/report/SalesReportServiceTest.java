package com.example.qrlogin.report;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.qrlogin.common.ApiException;
import com.example.qrlogin.order.FoodOrder;
import com.example.qrlogin.order.FoodOrderRepository;
import com.example.qrlogin.order.OrderLine;
import com.example.qrlogin.order.PaymentMethod;
import com.example.qrlogin.order.PaymentStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class SalesReportServiceTest {

    @Mock
    private FoodOrderRepository orders;

    @InjectMocks
    private SalesReportService service;

    @Test
    void aggregatesPaidItemsAndRevenueByPaymentMethodForBusinessDay() {
        FoodOrder cashOrder = order(PaymentMethod.CASH, "6.00", line(41L, "Noodles", 2, "6.00"));
        FoodOrder kpayOrder = order(PaymentMethod.KPAY, "5.00", line(41L, "Noodles", 1, "5.00"));
        when(orders.findAllByPaymentStatusAndPaidAtGreaterThanEqualAndPaidAtLessThanOrderByPaidAtAsc(
                eq(PaymentStatus.PAID), any(Instant.class), any(Instant.class)))
                .thenReturn(List.of(cashOrder, kpayOrder));

        SalesReportDto report = service.getReport(SalesPeriod.DAY, "2026-03-15");

        assertThat(report.paidOrders()).isEqualTo(2);
        assertThat(report.unitsSold()).isEqualTo(3);
        assertThat(report.totalRevenue()).isEqualByComparingTo("11.00");
        assertThat(report.cashRevenue()).isEqualByComparingTo("6.00");
        assertThat(report.kpayRevenue()).isEqualByComparingTo("5.00");
        assertThat(report.items()).singleElement().satisfies(item -> {
            assertThat(item.name()).isEqualTo("Noodles");
            assertThat(item.unitsSold()).isEqualTo(3);
            assertThat(item.revenue()).isEqualByComparingTo("11.00");
            assertThat(item.cashUnits()).isEqualTo(2);
            assertThat(item.kpayUnits()).isEqualTo(1);
        });

        ArgumentCaptor<Instant> from = ArgumentCaptor.forClass(Instant.class);
        ArgumentCaptor<Instant> to = ArgumentCaptor.forClass(Instant.class);
        verify(orders).findAllByPaymentStatusAndPaidAtGreaterThanEqualAndPaidAtLessThanOrderByPaidAtAsc(
                eq(PaymentStatus.PAID), from.capture(), to.capture());
        assertThat(from.getValue()).isEqualTo(Instant.parse("2026-03-14T17:30:00Z"));
        assertThat(to.getValue()).isEqualTo(Instant.parse("2026-03-15T17:30:00Z"));
    }

    @Test
    void reportRangesCoverWholeMonthAndYear() {
        when(orders.findAllByPaymentStatusAndPaidAtGreaterThanEqualAndPaidAtLessThanOrderByPaidAtAsc(
                eq(PaymentStatus.PAID), any(Instant.class), any(Instant.class)))
                .thenReturn(List.of());
        ArgumentCaptor<Instant> from = ArgumentCaptor.forClass(Instant.class);
        ArgumentCaptor<Instant> to = ArgumentCaptor.forClass(Instant.class);

        service.getReport(SalesPeriod.MONTH, "2024-02");
        service.getReport(SalesPeriod.YEAR, "2025");

        verify(orders, org.mockito.Mockito.times(2))
                .findAllByPaymentStatusAndPaidAtGreaterThanEqualAndPaidAtLessThanOrderByPaidAtAsc(
                        eq(PaymentStatus.PAID), from.capture(), to.capture());
        assertThat(from.getAllValues()).containsExactly(
                Instant.parse("2024-01-31T17:30:00Z"),
                Instant.parse("2024-12-31T17:30:00Z"));
        assertThat(to.getAllValues()).containsExactly(
                Instant.parse("2024-02-29T17:30:00Z"),
                Instant.parse("2025-12-31T17:30:00Z"));
    }

    @Test
    void rejectsMalformedPeriodDate() {
        assertThatThrownBy(() -> service.getReport(SalesPeriod.DAY, "not-a-date"))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getStatus())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    private static FoodOrder order(PaymentMethod method, String total, OrderLine line) {
        FoodOrder order = mock(FoodOrder.class);
        when(order.getPaymentMethod()).thenReturn(method);
        when(order.getTotal()).thenReturn(new BigDecimal(total));
        when(order.getLines()).thenReturn(List.of(line));
        return order;
    }

    private static OrderLine line(Long menuItemId, String name, int quantity, String total) {
        OrderLine line = mock(OrderLine.class);
        when(line.getMenuItemId()).thenReturn(menuItemId);
        when(line.getName()).thenReturn(name);
        when(line.getQuantity()).thenReturn(quantity);
        when(line.getLineTotal()).thenReturn(new BigDecimal(total));
        return line;
    }
}
