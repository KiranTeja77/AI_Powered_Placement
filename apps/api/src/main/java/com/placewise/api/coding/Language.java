package com.placewise.api.coding;

import java.util.Arrays;
import java.util.Optional;

/**
 * The languages a student can write in, and exactly which runtime each one runs on. The versions are
 * the ones baked into the runner image (infra/piston); a student never picks a version.
 */
public enum Language {
    PYTHON("python", "python", "3.12.0", "main.py", 1.5),
    JAVA("java", "java", "21.0.5", "Main.java", 2.0),
    CPP("cpp", "c++", "10.2.0", "main.cpp", 1.0),
    JAVASCRIPT("javascript", "javascript", "20.11.1", "main.js", 1.5);

    private final String code;
    private final String runtime;
    private final String version;
    private final String fileName;
    private final double timeFactor;

    Language(String code, String runtime, String version, String fileName, double timeFactor) {
        this.timeFactor = timeFactor;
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

    /**
     * How many times the problem's base limit this language gets: Java starts a virtual machine and
     * Python and JavaScript are interpreted, so they are given longer than compiled C++.
     */
    public double timeFactor() {
        return timeFactor;
    }

    /** The limit for one test in this language, in milliseconds, from the problem's base limit. */
    public int limitMs(int baseLimitMs) {
        return (int) Math.round(baseLimitMs * timeFactor);
    }

    public static Optional<Language> fromCode(String code) {
        return Arrays.stream(values()).filter(l -> l.code.equals(code)).findFirst();
    }
}
