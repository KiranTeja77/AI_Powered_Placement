package com.placewise.api.coding;

import java.util.Arrays;
import java.util.Optional;

/**
 * The languages a student can write in, and exactly which runtime each one runs on. The versions are
 * the ones baked into the runner image (infra/piston); a student never picks a version.
 */
public enum Language {
    PYTHON("python", "python", "3.12.0", "main.py"),
    JAVA("java", "java", "21.0.5", "Main.java"),
    CPP("cpp", "c++", "10.2.0", "main.cpp"),
    JAVASCRIPT("javascript", "javascript", "20.11.1", "main.js");

    private final String code;
    private final String runtime;
    private final String version;
    private final String fileName;

    Language(String code, String runtime, String version, String fileName) {
        this.code = code;
        this.runtime = runtime;
        this.version = version;
        this.fileName = fileName;
    }

    /** The value used in the API and in the database. */
    public String code() {
        return code;
    }

    /** The runtime's name in the runner. */
    public String runtime() {
        return runtime;
    }

    public String version() {
        return version;
    }

    public String fileName() {
        return fileName;
    }

    public static Optional<Language> fromCode(String code) {
        return Arrays.stream(values()).filter(l -> l.code.equals(code)).findFirst();
    }
}
