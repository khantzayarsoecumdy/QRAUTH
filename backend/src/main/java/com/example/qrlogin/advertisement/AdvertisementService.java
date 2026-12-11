package com.example.qrlogin.advertisement;

import com.example.qrlogin.advertisement.AdvertisementDtos.ActiveRequest;
import com.example.qrlogin.advertisement.AdvertisementDtos.AdvertisementDto;
import com.example.qrlogin.advertisement.AdvertisementDtos.AdvertisementRequest;
import com.example.qrlogin.common.ApiException;
import com.example.qrlogin.menu.MenuImageService;
import com.example.qrlogin.menu.MenuItemRepository;
import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

@Service
public class AdvertisementService {

    private final AdvertisementRepository advertisements;
    private final MenuImageService images;
    private final MenuItemRepository menuItems;

    public AdvertisementService(AdvertisementRepository advertisements, MenuImageService images, MenuItemRepository menuItems) {
        this.advertisements = advertisements;
        this.images = images;
        this.menuItems = menuItems;
    }

    @Transactional(readOnly = true)
    public List<AdvertisementDto> listActive() {
        return advertisements.findAllByActiveTrueOrderByIdDesc().stream()
                .map(AdvertisementDto::from).toList();
    }

    @Transactional(readOnly = true)
    public List<AdvertisementDto> listAll() {
        return advertisements.findAllByOrderByIdDesc().stream()
                .map(AdvertisementDto::from).toList();
    }

    @Transactional
    public AdvertisementDto create(AdvertisementRequest request, MultipartFile image) {
        if (image == null || image.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Choose an advertisement image");
        }
        String linkUrl = normalizeLink(request.linkUrl());
        String imageUrl = images.store(image);
        try {
            Advertisement advertisement = new Advertisement();
            apply(advertisement, request, linkUrl);
            advertisement.setImageUrl(imageUrl);
            return AdvertisementDto.from(advertisements.save(advertisement));
        } catch (RuntimeException e) {
            images.delete(imageUrl);
            throw e;
        }
    }

    @Transactional
    public AdvertisementDto update(Long id, AdvertisementRequest request, MultipartFile image) {
        Advertisement advertisement = find(id);
        String linkUrl = normalizeLink(request.linkUrl());
        String oldImageUrl = advertisement.getImageUrl();
        String newImageUrl = image == null || image.isEmpty() ? null : images.store(image);
        try {
            apply(advertisement, request, linkUrl);
            if (newImageUrl != null) {
                advertisement.setImageUrl(newImageUrl);
            }
            AdvertisementDto updated = AdvertisementDto.from(advertisements.save(advertisement));
            if (!Objects.equals(oldImageUrl, advertisement.getImageUrl())) {
                deleteImageAfterCommit(oldImageUrl);
            }
            return updated;
        } catch (RuntimeException e) {
            images.delete(newImageUrl);
            throw e;
        }
    }

    @Transactional
    public AdvertisementDto setActive(Long id, ActiveRequest request) {
        Advertisement advertisement = find(id);
        advertisement.setActive(request.active());
        return AdvertisementDto.from(advertisement);
    }

    @Transactional
    public void delete(Long id) {
        Advertisement advertisement = find(id);
        advertisements.delete(advertisement);
        deleteImageAfterCommit(advertisement.getImageUrl());
    }

    private void apply(Advertisement advertisement, AdvertisementRequest request, String linkUrl) {
        advertisement.setTitle(request.title().trim());
        advertisement.setCaption(blankToNull(request.caption()));
        advertisement.setLinkUrl(linkUrl);
        if (request.menuItemId() != null && !menuItems.existsById(request.menuItemId())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "That menu item does not exist");
        }
        advertisement.setMenuItemId(request.menuItemId());
    }

    private Advertisement find(Long id) {
        return advertisements.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Advertisement not found"));
    }

    private void deleteImageAfterCommit(String imageUrl) {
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

    private static String normalizeLink(String linkUrl) {
        String value = blankToNull(linkUrl);
        if (value == null) {
            return null;
        }
        try {
            URI uri = URI.create(value);
            String scheme = uri.getScheme();
            if (uri.getHost() == null || scheme == null
                    || !(scheme.toLowerCase(Locale.ROOT).equals("http")
                            || scheme.toLowerCase(Locale.ROOT).equals("https"))) {
                throw new IllegalArgumentException();
            }
            return uri.toASCIIString();
        } catch (IllegalArgumentException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Link must be a valid http or https URL");
        }
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
