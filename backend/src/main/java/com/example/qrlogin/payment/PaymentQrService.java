package com.example.qrlogin.payment;

import com.example.qrlogin.common.ApiException;
import com.example.qrlogin.menu.MenuImageService;
import java.util.Objects;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

@Service
public class PaymentQrService {

    private static final long SETTINGS_ID = 1L;

    private final PaymentQrSettingsRepository settings;
    private final MenuImageService images;

    public PaymentQrService(PaymentQrSettingsRepository settings, MenuImageService images) {
        this.settings = settings;
        this.images = images;
    }

    @Transactional(readOnly = true)
    public PaymentQrDto get() {
        return new PaymentQrDto(settings.findById(SETTINGS_ID).map(PaymentQrSettings::getImageUrl).orElse(null));
    }

    @Transactional
    public PaymentQrDto update(MultipartFile upload) {
        if (upload == null || upload.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Choose a KPay QR image to upload");
        }
        String newImageUrl = images.store(upload);
        PaymentQrSettings paymentSettings = settings.findById(SETTINGS_ID).orElseGet(PaymentQrSettings::new);
        String oldImageUrl = paymentSettings.getImageUrl();
        try {
            paymentSettings.setImageUrl(newImageUrl);
            PaymentQrSettings saved = settings.save(paymentSettings);
            if (!Objects.equals(oldImageUrl, newImageUrl)) {
                deleteAfterCommit(oldImageUrl);
            }
            return new PaymentQrDto(saved.getImageUrl());
        } catch (RuntimeException e) {
            images.delete(newImageUrl);
            throw e;
        }
    }

    private void deleteAfterCommit(String imageUrl) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    images.delete(imageUrl);
                }
            });
        } else {
            images.delete(imageUrl);
        }
    }
}
