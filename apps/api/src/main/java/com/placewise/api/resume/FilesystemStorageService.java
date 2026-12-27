package com.placewise.api.resume;

import com.placewise.api.common.AppProperties;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Files on a private directory (a Docker volume in compose). A key is {@code <owner>/<random>}, both
 * parts UUIDs the server made, so a file name from a student can never become part of a path.
 */
@Component
class FilesystemStorageService implements StorageService {

    private static final Pattern KEY = Pattern.compile(
            "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/"
                    + "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");

    private final Path root;

    FilesystemStorageService(AppProperties props) {
        this.root = Path.of(props.upload().storagePath()).toAbsolutePath().normalize();
    }

    @Override
    public String store(UUID ownerId, byte[] content) {
        String key = ownerId + "/" + UUID.randomUUID();
        Path file = resolve(key);
        try {
            Files.createDirectories(file.getParent());
            Files.write(file, content, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
            restrict(file);
        } catch (IOException e) {
            throw new StorageException("The file could not be stored", e);
        }
        return key;
    }

    @Override
    public byte[] read(String key) {
        try {
            return Files.readAllBytes(resolve(key));
        } catch (NoSuchFileException e) {
            throw new StorageException("The file is not in storage", e);
        } catch (IOException e) {
            throw new StorageException("The file could not be read", e);
        }
    }

    @Override
    public void delete(String key) {
        try {
            Files.deleteIfExists(resolve(key));
        } catch (IOException e) {
            throw new StorageException("The file could not be removed", e);
        }
    }

    private Path resolve(String key) {
        if (key == null || !KEY.matcher(key).matches()) {
            throw new StorageException("Not a storage key", null);
        }
        Path file = root.resolve(key).normalize();
        if (!file.startsWith(root)) {
            throw new StorageException("Not a storage key", null);
        }
        return file;
    }

    /** Owner read and write only, where the file system has permissions. */
    private static void restrict(Path file) {
        try {
            Files.setPosixFilePermissions(file, PosixFilePermissions.fromString("rw-------"));
        } catch (UnsupportedOperationException | IOException ignored) {
            // Windows: the directory is private to the account already.
        }
    }
}
