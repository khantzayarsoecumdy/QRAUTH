package com.example.qrlogin.report;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.qrlogin.order.FoodOrder;
import com.example.qrlogin.order.FoodOrderRepository;
import com.example.qrlogin.order.PaymentMethod;
import com.example.qrlogin.order.PaymentStatus;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.MOCK,
        properties = {
                "spring.datasource.url=jdbc:h2:mem:sales-report-test;DB_CLOSE_DELAY=-1",
                "spring.jpa.hibernate.ddl-auto=create-drop",
                "app.menu.seed-sample=false"
        })
class SalesReportRepositoryIntegrationTest {

    @Autowired
    private FoodOrderRepository orders;

    @Test
    void repositoryQuerySelectsOnlyPaidOrdersByPaidAt() {
        FoodOrder paid = createOrder(PaymentMethod.CASH);
        paid.markPaid();
        orders.saveAndFlush(paid);

        FoodOrder unpaid = createOrder(PaymentMethod.KPAY);
        orders.saveAndFlush(unpaid);

        Instant from = paid.getPaidAt().minusSeconds(1);
        Instant to = paid.getPaidAt().plusSeconds(1);
        var result = orders.findAllByPaymentStatusAndPaidAtGreaterThanEqualAndPaidAtLessThanOrderByPaidAtAsc(
                PaymentStatus.PAID, from, to);

        assertThat(result).extracting(FoodOrder::getId).containsExactly(paid.getId());
    }

    private static FoodOrder createOrder(PaymentMethod method) {
        FoodOrder order = new FoodOrder();
        order.setCustomerId(1L);
        order.setCustomerUsername("report-test");
        order.setCustomerName("Report test");
        order.setPaymentMethod(method);
        return order;
    }
}
