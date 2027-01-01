package com.placewise.api.coding;

/** The outcome of one test, or of a whole submission. The code is what the API and database store. */
public enum Verdict {
    ACCEPTED("accepted"),
    WRONG_ANSWER("wrong_answer"),
    TIME_LIMIT("time_limit"),
    RUNTIME_ERROR("runtime_error"),
    COMPILE_ERROR("compile_error");

    private final String code;

    Verdict(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }
}
