package com.example.qrlogin.user;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

    Optional<AppUser> findByUsernameIgnoreCase(String username);

    Optional<AppUser> findByQrTokenHash(String qrTokenHash);

    boolean existsByUsernameIgnoreCase(String username);

    boolean existsByRole(Role role);

    List<AppUser> findAllByRoleOrderByCreatedAtDesc(Role role);
}
