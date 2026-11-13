package com.example.qrlogin;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class QrLoginApplication {

    public static void main(String[] args) {
        SpringApplication.run(QrLoginApplication.class, args);
    }
}
