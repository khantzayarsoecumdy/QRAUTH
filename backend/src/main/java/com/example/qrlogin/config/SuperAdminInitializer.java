package com.example.qrlogin.config;

import com.example.qrlogin.user.AppUser;
import com.example.qrlogin.user.AppUserRepository;
import com.example.qrlogin.user.Role;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Creates the super admin account on first startup. */
@Component
public class SuperAdminInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SuperAdminInitializer.class);
    private static final String DEFAULT_PASSWORD = "Admin@123";

    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final AppProperties props;

    public SuperAdminInitializer(AppUserRepository users, PasswordEncoder passwordEncoder, AppProperties props) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.props = props;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (users.existsByRole(Role.SUPER_ADMIN)) {
            return;
        }
        AppProperties.SuperAdmin cfg = props.superAdmin();
        AppUser admin = new AppUser();
        admin.setUsername(cfg.username());
        admin.setFullName(cfg.fullName());
        admin.setRole(Role.SUPER_ADMIN);
        admin.setPasswordHash(passwordEncoder.encode(cfg.password()));
        admin.setEnabled(true);
        users.save(admin);

        log.info("Created super admin account '{}'", cfg.username());
        if (DEFAULT_PASSWORD.equals(cfg.password())) {
            log.warn("Super admin is using the DEFAULT password. Set SUPER_ADMIN_PASSWORD before going to production.");
        }
    }
}
