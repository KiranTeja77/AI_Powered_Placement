package com.placewise.api.coding;

/** The code runner cannot be reached, is too slow or answered with an error. Nothing is saved then. */
public class RunnerUnavailableException extends RuntimeException {

    public RunnerUnavailableException(String reason, Throwable cause) {
        super(reason, cause);
    }
}
