package com.example.qrlogin.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.util.UUID;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import org.springframework.boot.DefaultApplicationArguments;

class LegacySchemaMigratorTest {

    @Test
    void upgradesOldSchemaIdempotently() throws Exception {
        String databaseUrl = "jdbc:h2:mem:legacy-schema-" + UUID.randomUUID() + ";DB_CLOSE_DELAY=-1";
        try (Connection connection = DriverManager.getConnection(databaseUrl);
                Statement statement = connection.createStatement()) {
            statement.execute("CREATE TABLE app_users (id BIGINT PRIMARY KEY, role ENUM('SUPER_ADMIN', 'USER') NOT NULL)");
            statement.execute("INSERT INTO app_users (id, role) VALUES (1, 'SUPER_ADMIN')");
            statement.execute("CREATE TABLE food_orders (id BIGINT PRIMARY KEY)");
            statement.execute("INSERT INTO food_orders (id) VALUES (1)");
        }

        var dataSource = new JdbcDataSource();
        dataSource.setURL(databaseUrl);
        var migrator = new LegacySchemaMigrator(dataSource);
        migrator.run(new DefaultApplicationArguments(new String[0]));
        migrator.run(new DefaultApplicationArguments(new String[0]));

        try (Connection connection = dataSource.getConnection();
                Statement statement = connection.createStatement()) {
            try (var result = statement.executeQuery("SELECT role FROM app_users WHERE id = 1")) {
                assertThat(result.next()).isTrue();
                assertThat(result.getString(1)).isEqualTo("SUPER_ADMIN");
            }
            statement.execute("INSERT INTO app_users (id, role) VALUES (2, 'ADMIN')");
            try (var result = statement.executeQuery("SELECT customer_visible FROM food_orders WHERE id = 1")) {
                assertThat(result.next()).isTrue();
                assertThat(result.getBoolean(1)).isFalse();
            }
            try (var result = statement.executeQuery("SELECT payment_method FROM food_orders WHERE id = 1")) {
                assertThat(result.next()).isTrue();
                assertThat(result.getString(1)).isEqualTo("KPAY");
            }
        }
    }
}
