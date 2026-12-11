package com.example.qrlogin.advertisement;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AdvertisementRepository extends JpaRepository<Advertisement, Long> {

    List<Advertisement> findAllByActiveTrueOrderByIdDesc();

    List<Advertisement> findAllByOrderByIdDesc();
}
