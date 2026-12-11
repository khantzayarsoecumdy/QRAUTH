package com.example.qrlogin.report;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record SalesReportDto(
        SalesPeriod period,
        String periodValue,
        LocalDate startDate,
        LocalDate endDate,
        long paidOrders,
        long unitsSold,
        BigDecimal totalRevenue,
        BigDecimal cashRevenue,
        BigDecimal kpayRevenue,
        List<ItemSalesDto> items) {

    public record ItemSalesDto(
            Long menuItemId,
            String name,
            long unitsSold,
            BigDecimal revenue,
            long cashUnits,
            BigDecimal cashRevenue,
            long kpayUnits,
            BigDecimal kpayRevenue) {}
}
