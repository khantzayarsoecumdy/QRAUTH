package com.example.qrlogin.menu;

import com.example.qrlogin.common.ApiException;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Iterator;
import java.util.Locale;
import java.util.UUID;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
public class MenuImageService {

    private static final Logger log = LoggerFactory.getLogger(MenuImageService.class);
    private static final int MAX_FILE_BYTES = 5 * 1024 * 1024;
    private static final int MAX_DIMENSION = 4096;
    private static final long MAX_PIXELS = 16_000_000L;
    private static final String URL_PREFIX = "/api/menu/images/";
    private static final String FILENAME_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.png";

    private final Path directory;

    public MenuImageService(@Value("${app.menu.image-dir:./uploads/menu}") String imageDirectory) {
        directory = Path.of(imageDirectory).toAbsolutePath().normalize();
    }

    public String store(MultipartFile upload) {
        if (upload.getSize() > MAX_FILE_BYTES) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Image must be 5 MB or smaller");
        }

        try {
            byte[] original = upload.getBytes();
            BufferedImage image = decode(original);
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            if (!ImageIO.write(image, "png", output)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Use a PNG or JPEG image");
            }

            String filename = UUID.randomUUID() + ".png";
            Files.createDirectories(directory);
            Files.write(directory.resolve(filename), output.toByteArray(),
                    StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
            return URL_PREFIX + filename;
        } catch (IOException e) {
            log.error("Could not save uploaded image to the configured image directory", e);
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR,
                    "The image could not be saved. Check that MENU_IMAGE_DIR is writable.");
        }
    }

    public Resource load(String filename) {
        if (!filename.matches(FILENAME_PATTERN)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Menu image not found");
        }
        Path image = directory.resolve(filename).normalize();
        if (!image.startsWith(directory) || !Files.isRegularFile(image)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Menu image not found");
        }
        return new FileSystemResource(image);
    }

    public void delete(String imageUrl) {
        if (imageUrl == null || !imageUrl.startsWith(URL_PREFIX)) {
            return;
        }
        String filename = imageUrl.substring(URL_PREFIX.length());
        if (!filename.matches(FILENAME_PATTERN)) {
            return;
        }
        try {
            Files.deleteIfExists(directory.resolve(filename));
        } catch (IOException e) {
            log.error("Could not delete old menu image {}", filename, e);
        }
    }

    private static BufferedImage decode(byte[] bytes) throws IOException {
        try (ImageInputStream input = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Use a PNG or JPEG image");
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(input, true, true);
                String format = reader.getFormatName().toLowerCase(Locale.ROOT);
                if (!format.equals("png") && !format.equals("jpeg") && !format.equals("jpg")) {
                    throw new ApiException(HttpStatus.BAD_REQUEST, "Use a PNG or JPEG image");
                }
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if (width > MAX_DIMENSION || height > MAX_DIMENSION || (long) width * height > MAX_PIXELS) {
                    throw new ApiException(HttpStatus.BAD_REQUEST, "Image dimensions must be 4096 x 4096 or smaller");
                }
                BufferedImage image = reader.read(0);
                if (image == null) {
                    throw new ApiException(HttpStatus.BAD_REQUEST, "The image could not be decoded");
                }
                return image;
            } finally {
                reader.dispose();
            }
        }
    }
}
