package com.example.qrlogin.qr;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.WriterException;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * Creates the secret login tokens that are encoded in QR codes, and renders them as PNG images.
 *
 * QR content format: {@code QRLOGIN:<43 chars of base64url, 256 bits of randomness>}
 */
@Service
public class QrCodeService {

    public static final String PAYLOAD_PREFIX = "QRLOGIN:";
    private static final int QR_SIZE_PX = 360;

    private final SecureRandom secureRandom = new SecureRandom();

    /** A new random secret (256 bits), base64url without padding. */
    public String newSecret() {
        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public String toPayload(String secret) {
        return PAYLOAD_PREFIX + secret;
    }

    /** Extracts the secret from scanned QR text, or empty if it is not one of our QR codes. */
    public Optional<String> extractSecret(String scannedText) {
        if (scannedText == null) {
            return Optional.empty();
        }
        String text = scannedText.trim();
        if (!text.startsWith(PAYLOAD_PREFIX)) {
            return Optional.empty();
        }
        String secret = text.substring(PAYLOAD_PREFIX.length());
        return secret.matches("[A-Za-z0-9_-]{43}") ? Optional.of(secret) : Optional.empty();
    }

    /** SHA-256 hex digest; this is what gets stored in the database. */
    public String hash(String secret) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }

    /** Renders the payload as a PNG and returns it as a {@code data:image/png;base64,...} URL. */
    public String toPngDataUrl(String payload) {
        try {
            BitMatrix matrix = new QRCodeWriter().encode(payload, BarcodeFormat.QR_CODE, QR_SIZE_PX, QR_SIZE_PX,
                    Map.of(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M,
                            EncodeHintType.MARGIN, 2,
                            EncodeHintType.CHARACTER_SET, "UTF-8"));
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            MatrixToImageWriter.writeToStream(matrix, "PNG", out);
            return "data:image/png;base64," + Base64.getEncoder().encodeToString(out.toByteArray());
        } catch (WriterException e) {
            throw new IllegalStateException("Could not generate QR code", e);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
