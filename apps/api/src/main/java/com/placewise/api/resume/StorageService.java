package com.placewise.api.resume;

import java.util.UUID;

/**
 * Keeps the bytes of uploaded files. The database holds who owns a file; this holds the file.
 * A different implementation (object storage) can replace the filesystem one without touching the
 * code that uses it.
 */
public interface StorageService {

    /** Raised when a file cannot be written, read or removed. The message never names a path. */
    class StorageException extends RuntimeException {
        public StorageException(String message, Throwable cause) {
            super(message, cause);
        }
    }

    /** Stores the content for an owner and returns an opaque key to read or delete it later. */
    String store(UUID ownerId, byte[] content);

    /** The stored bytes. Throws {@link StorageException} when the key is unknown. */
    byte[] read(String key);

    /** Removes the file. Removing a file that is already gone is not an error. */
    void delete(String key);
}
