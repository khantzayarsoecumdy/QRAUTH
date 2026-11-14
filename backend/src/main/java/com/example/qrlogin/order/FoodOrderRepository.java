package com.example.qrlogin.order;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FoodOrderRepository extends JpaRepository<FoodOrder, Long> {

    @EntityGraph(attributePaths = "lines")
    List<FoodOrder> findAllByCustomerIdOrderByIdDesc(Long customerId);

    @EntityGraph(attributePaths = "lines")
    List<FoodOrder> findAllByOrderByIdDesc();

    @EntityGraph(attributePaths = "lines")
    List<FoodOrder> findAllByStatusOrderByIdDesc(OrderStatus status);

    /**
     * Row lock for status changes, so a customer cancelling and the kitchen accepting the same
     * order at the same moment are applied one after the other, and the second one sees the result.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from FoodOrder o where o.id = :id")
    Optional<FoodOrder> findByIdForUpdate(@Param("id") Long id);
}
