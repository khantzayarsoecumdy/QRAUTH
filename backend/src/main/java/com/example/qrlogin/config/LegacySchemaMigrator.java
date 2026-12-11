package com.example.qrlogin.config;

import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Locale;
import javax.sql.DataSource;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/** Repairs schema changes that Hibernate's update mode cannot apply to existing enum columns. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class LegacySchemaMigrator implements ApplicationRunner {

    private final DataSource dataSource;

    public LegacySchemaMigrator(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    @Override
    public void run(ApplicationArguments args) throws SQLException {
        try (Connection connection = dataSource.getConnection()) {
            migrateRoleColumn(connection);
            addCustomerVisibilityColumn(connection);
            addPaymentMethodColumn(connection);
        }
    }

    private static void migrateRoleColumn(Connection connection) throws SQLException {
        ColumnInfo role = findColumn(connection, "app_users", "role");
        if (role == null || !role.typeName().toUpperCase(Locale.ROOT).startsWith("ENUM")) {
            return;
        }

        String database = connection.getMetaData().getDatabaseProductName().toLowerCase(Locale.ROOT);
        String sql;
        if (database.contains("h2")) {
            sql = "ALTER TABLE app_users ALTER COLUMN role VARCHAR(20)";
        } else if (database.contains("mysql")) {
            sql = "ALTER TABLE app_users MODIFY COLUMN role VARCHAR(20) NOT NULL";
        } else {
            throw new IllegalStateException("Cannot migrate role enum for database: " + database);
        }
        try (Statement statement = connection.createStatement()) {
            statement.executeUpdate(sql);
        }
    }

    private static void addCustomerVisibilityColumn(Connection connection) throws SQLException {
        if (findColumn(connection, "food_orders", "customer_visible") != null) {
            return;
        }
        try (Statement statement = connection.createStatement()) {
            statement.executeUpdate(
                    "ALTER TABLE food_orders ADD COLUMN customer_visible BOOLEAN NOT NULL DEFAULT FALSE");
        }
    }

    private static void addPaymentMethodColumn(Connection connection) throws SQLException {
        if (findColumn(connection, "food_orders", "payment_method") != null) {
            return;
        }
        try (Statement statement = connection.createStatement()) {
            statement.executeUpdate(
                    "ALTER TABLE food_orders ADD COLUMN payment_method VARCHAR(20) NOT NULL DEFAULT 'KPAY'");
        }
    }

    private static ColumnInfo findColumn(Connection connection, String table, String column) throws SQLException {
        DatabaseMetaData metadata = connection.getMetaData();
        try (ResultSet columns = metadata.getColumns(connection.getCatalog(), connection.getSchema(), null, null)) {
            while (columns.next()) {
                if (table.equalsIgnoreCase(columns.getString("TABLE_NAME"))
                        && column.equalsIgnoreCase(columns.getString("COLUMN_NAME"))) {
                    return new ColumnInfo(columns.getString("TYPE_NAME"));
                }
            }
        }
        return null;
    }

    private record ColumnInfo(String typeName) {}
}
