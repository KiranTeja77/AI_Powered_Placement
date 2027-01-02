package com.placewise.api.coding;

import com.placewise.api.common.AppProperties;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.springframework.stereotype.Component;

/**
 * Runs one program against a list of tests and grades each. The first test runs alone: if the code does
 * not compile there is no point compiling it again for every other test. The rest run a few at a time
 * on a shared pool, so one student cannot fill the runner.
 */
@Component
public class CodeRunner {

    /** One test to run. {@code label} is what the student sees ("Sample 1", "Hidden 3"). */
    public record Case(int position, String label, String input, String expected) {}

    /** The result of one test. {@code stdout} is kept only so a sample run can show it. */
    public record Result(Case test, Verdict verdict, int timeMs, String stdout) {}

    private final PistonClient piston;
    private final ExecutorService pool;

    CodeRunner(PistonClient piston, AppProperties props) {
        this.piston = piston;
        this.pool = Executors.newFixedThreadPool(Math.max(1, props.coding().parallelTests()), r -> {
            Thread t = new Thread(r, "code-runner");
            t.setDaemon(true);
            return t;
        });
    }

    /**
     * Runs every case, each allowed the problem's base limit scaled for the language (see
     * {@link Language#limitMs(int)}). Throws {@link RunnerUnavailableException} if the runner fails on any of them.
     */
    public List<Result> runAll(Language language, String code, List<Case> cases, int timeLimitMs) {
        if (cases.isEmpty()) {
            return List.of();
        }
        Result first = runOne(language, code, cases.get(0), timeLimitMs);
        if (first.verdict() == Verdict.COMPILE_ERROR) {
            // The same code fails the same way on every test.
            List<Result> all = new ArrayList<>();
            for (Case c : cases) {
                all.add(new Result(c, Verdict.COMPILE_ERROR, 0, ""));
            }
            return all;
        }
        List<CompletableFuture<Result>> rest = new ArrayList<>();
        for (Case c : cases.subList(1, cases.size())) {
            rest.add(CompletableFuture.supplyAsync(() -> runOne(language, code, c, timeLimitMs), pool));
        }
        List<Result> results = new ArrayList<>();
        results.add(first);
        for (CompletableFuture<Result> f : rest) {
            try {
                results.add(f.get());
            } catch (ExecutionException e) {
                if (e.getCause() instanceof RunnerUnavailableException unavailable) {
                    throw unavailable;
                }
                throw new RunnerUnavailableException("The code runner failed", null);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new RunnerUnavailableException("The code runner was interrupted", null);
            }
        }
        return results;
    }

    private Result runOne(Language language, String code, Case c, int timeLimitMs) {
        RunOutcome outcome = piston.run(language, code, c.input(), language.limitMs(timeLimitMs));
        Verdict verdict = Grader.grade(outcome, c.expected(), language);
        return new Result(c, verdict, outcome.wallTimeMs(), outcome.stdout());
    }
}
