package com.example.qrlogin.user;

public enum Role {
    /** Logs in with username + password, manages QR accounts. */
    SUPER_ADMIN,
    /** Logs in by scanning the QR code issued by the super admin. */
    USER
}
