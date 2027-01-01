package com.placewise.api.coding;

import com.placewise.api.common.ApiException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Knows whether the code runner can really run programs. Piston answers its runtime list before it has
 * loaded every language, so "the port is open" is not enough: the runner is ready only when a trivial
 * program has run to completion in each of the four languages.
 *
 * <p>Until then Run and Submit answer "the runner is starting" instead of a generic error, and the
 * health endpoint says so. After it has been ready, a failure is reported as "unavailable".
 */
@Component
public class RunnerReadiness {

    private static final Logger log = LoggerFactory.getLogger(RunnerReadiness.class);

    /** How long after boot a runner that has never answered is still called "starting". */
    static final Duration START_WINDOW = Duration.ofMinutes(5);
    /** Requests that arrive while the runner is not ready share one probe made this recently. */
    private static final Duration SHARED_PROBE = Duration.ofSeconds(2);

    public enum Status {
        WARMING_UP("warming_up"), READY("ready"), UNAVAILABLE("unavailable");

        private final String label;

        Status(String label) {
            this.label = label;
        }

        public String label() {
            return label;
        }
    }

    /** One tiny program per language; each prints "ready". */
    static final Map<Language, String> PROBES = Map.of(
            Language.PYTHON, "print(\"ready\")\n",
            Language.JAVA, "public class Main { public static void main(String[] a) { System.out.println(\"ready\"); } }\n",
            Language.CPP, "#include <iostream>\nint main() { std::cout << \"ready\" << std::endl; }\n",
            Language.JAVASCRIPT, "console.log(\"ready\");\n");

    private final PistonClient piston;
    private final Clock clock;
    private final Instant bootedAt;
    private volatile boolean everReady;
    private volatile boolean ready;
    private volatile Instant lastProbe = Instant.EPOCH;
    RunnerReadiness(PistonClient piston, Clock clock) {
        this.piston = piston;
        this.clock = clock;
        this.bootedAt = clock.instant();
    }

    /** Probes in the background until the runner is ready; a no-op once it is. */
    @Scheduled(fixedDelayString = "${app.coding.readiness-interval:PT5S}",
            initialDelayString = "${app.coding.readiness-interval:PT5S}")
    void pollUntilReady() {
        if (!ready) {
            probe();
        }
    }

    public Status status() {
        if (ready) {
            return Status.READY;
        }
        if (everReady || clock.instant().isAfter(bootedAt.plus(START_WINDOW))) {
            return Status.UNAVAILABLE;
        }
        return Status.WARMING_UP;
    }

    /** Throws 503 unless the runner is ready, probing it first when it is not known to be. */
    public void requireReady() {
        if (ready) {
            return;
        }
        probeIfStale();
        if (!ready) {
            throw unavailable();
        }
    }

    /** A run failed in a way that means the runner is gone: the next request probes it again. */
    void reportFailure() {
        ready = false;
    }

    /** The 503 to send for the current state. */
    public ApiException unavailable() {
        if (status() == Status.WARMING_UP) {
            return ApiException.unavailable("runner_starting", "Runner is starting, try again in a moment.", 10);
        }
        return ApiException.unavailable("execution_unavailable",
                "Code execution is unavailable right now. Nothing was saved. Try again in a minute.", 30);
    }

    private synchronized void probeIfStale() {
        if (ready || clock.instant().isBefore(lastProbe.plus(SHARED_PROBE))) {
            return;
        }
        probe();
    }

    private synchronized boolean probe() {
        lastProbe = clock.instant();
        try {
            for (Map.Entry<Language, String> p : PROBES.entrySet()) {
                RunOutcome out = piston.run(p.getKey(), p.getValue(), "", 2000);
                boolean fine = !out.compileFailed() && !out.timedOut() && out.exitCode() != null
                        && out.exitCode() == 0 && "ready".equals(out.stdout().trim());
                if (!fine) {
                    ready = false;
                    return false;
                }
            }
        } catch (RunnerUnavailableException e) {
            ready = false;
            return false;
        }
        if (!everReady) {
            log.info("Code runner is ready");
        }
        everReady = true;
        ready = true;
        return true;
    }

    /** Forgets what is known, as at a fresh boot. For tests. */
    void reset() {
        ready = false;
        everReady = false;
        lastProbe = Instant.EPOCH;
    }
}
