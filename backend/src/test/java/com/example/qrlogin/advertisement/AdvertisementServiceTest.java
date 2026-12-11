package com.example.qrlogin.advertisement;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.example.qrlogin.advertisement.AdvertisementDtos.AdvertisementRequest;
import com.example.qrlogin.common.ApiException;
import com.example.qrlogin.menu.MenuImageService;
import com.example.qrlogin.menu.MenuItemRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.multipart.MultipartFile;

class AdvertisementServiceTest {

    private final AdvertisementRepository advertisements = mock(AdvertisementRepository.class);
    private final MenuImageService images = mock(MenuImageService.class);
    private final MenuItemRepository menuItems = mock(MenuItemRepository.class);
    private final AdvertisementService service = new AdvertisementService(advertisements, images, menuItems);

    @BeforeEach
    void setUp() {
        when(advertisements.save(any(Advertisement.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void createStoresAnActiveAdvertisementWithNormalizedFields() {
        MultipartFile image = mock(MultipartFile.class);
        when(image.isEmpty()).thenReturn(false);
        when(images.store(image)).thenReturn("/api/menu/images/ad.png");

        var saved = service.create(
                new AdvertisementRequest("  Lunch special  ", "  Fresh from the kitchen  ", "https://food.example/offer ", null),
                image);

        assertThat(saved.title()).isEqualTo("Lunch special");
        assertThat(saved.caption()).isEqualTo("Fresh from the kitchen");
        assertThat(saved.linkUrl()).isEqualTo("https://food.example/offer");
        assertThat(saved.imageUrl()).isEqualTo("/api/menu/images/ad.png");
        assertThat(saved.active()).isTrue();
    }

    @Test
    void rejectsNonHttpLinksBeforeSavingAnImage() {
        MultipartFile image = mock(MultipartFile.class);

        assertThatThrownBy(() -> service.create(
                new AdvertisementRequest("Lunch special", null, "javascript:alert(1)", null), image))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getStatus())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        verifyNoInteractions(advertisements, images);
    }
}
