package com.example.qrlogin.report;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/reports")
public class AdminSalesReportController {

    private final SalesReportService service;

    public AdminSalesReportController(SalesReportService service) {
        this.service = service;
    }

    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @GetMapping("/sales")
    public SalesReportDto sales(@RequestParam SalesPeriod period, @RequestParam String date) {
        return service.getReport(period, date);
    }
}
