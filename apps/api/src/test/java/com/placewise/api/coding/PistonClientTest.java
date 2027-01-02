package com.placewise.api.coding;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.placewise.api.common.AppProperties;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/** Reading the runner's answers, and what happens when it cannot be reached. */
class PistonClientTest {

    private static PistonClient client(String url) {
        AppProperties props = new AppProperties("http://localhost",
                new AppProperties.Jwt("x".repeat(32), Duration.ofMinutes(15)),
                new AppProperties.Auth(Duration.ofDays(7), Duration.ofMinutes(30), 4, 5, Duration.ofMinutes(15),
                        Duration.ofSeconds(10), Duration.ofHours(24)),
                new AppProperties.Cookie(true), new AppProperties.Mail("a@b.c"), new AppProperties.Admin(null, null),
                new AppProperties.Ai("http://localhost:8000", Duration.ofSeconds(10)), false,
                new AppProperties.Upload(Duration.ofSeconds(60), 20, "build/test-files"),
                new AppProperties.Coding(url, Duration.ofSeconds(2), 10, 4));
        return new PistonClient(props, JsonMapper.builder().build());
    }

    private final PistonClient client = client("http://127.0.0.1:1");

    @Test
    void aNormalRunIsReadAsItsOutputAndExitCode() {
        RunOutcome out = client.read("""
                {"language":"python","version":"3.12.0",
                 "run":{"stdout":"5\\n","stderr":"","code":0,"signal":null,"status":null,"wall_time":41}}""");
        assertThat(out.stdout()).isEqualTo("5\n");
        assertThat(out.exitCode()).isZero();
        assertThat(out.timedOut()).isFalse();
        assertThat(out.compileFailed()).isFalse();
        assertThat(out.wallTimeMs()).isEqualTo(41);
    }

    @Test
    void aTimeoutAndAnOutputFloodAreRecognisedFromTheRunnersStatus() {
        RunOutcome slow = client.read("""
                {"run":{"stdout":"","stderr":"","code":null,"signal":"SIGKILL","status":"TO","wall_time":2101}}""");
        assertThat(slow.timedOut()).isTrue();
        assertThat(slow.exitCode()).isNull();
        RunOutcome flood = client.read("""
                {"run":{"stdout":"xxxx","stderr":"","code":0,"signal":null,"status":"OL","wall_time":30}}""");
        assertThat(flood.outputLimitHit()).isTrue();
    }

    @Test
    void aFailedCompileIsReadEvenWhenTheRunnerSendsNoRunAtAll() {
        RunOutcome withRun = client.read("""
                {"compile":{"code":1,"stderr":"error"},"run":{"code":1,"stdout":"","stderr":"","status":"RE"}}""");
        assertThat(withRun.compileFailed()).isTrue();
        RunOutcome withoutRun = client.read("""
                {"compile":{"code":1,"stderr":"error"}}""");
        assertThat(withoutRun.compileFailed()).isTrue();
    }

    @Test
    void aCompileThatWorkedIsNotAFailure() {
        RunOutcome out = client.read("""
                {"compile":{"code":0,"stderr":""},"run":{"code":0,"stdout":"1","stderr":"","status":null}}""");
        assertThat(out.compileFailed()).isFalse();
    }

    @Test
    void aRefusalOrGarbageIsTreatedAsTheRunnerBeingUnavailable() {
        assertThatThrownBy(() -> client.read("{\"message\":\"Runtime not found\"}"))
                .isInstanceOf(RunnerUnavailableException.class);
        assertThatThrownBy(() -> client.read("not json at all")).isInstanceOf(RunnerUnavailableException.class);
    }

    @Test
    void theRunTimeLimitSentIsTheOneGivenAndNeverMoreThanTheCeiling() {
        assertThat(PistonClient.request(Language.JAVA, "x", "", 4000)).containsEntry("run_timeout", 4000)
                .containsEntry("run_cpu_time", 5000);
        assertThat(PistonClient.request(Language.CPP, "x", "", 2000)).containsEntry("run_timeout", 2000);
        assertThat(PistonClient.request(Language.PYTHON, "x", "", 60_000)).containsEntry("run_timeout", 4000);
    }

    @Test
    void aRunnerThatCannotBeReachedIsUnavailableAndTheErrorCarriesNoCode() {
        assertThatThrownBy(() -> client.run(Language.PYTHON, "print('secret source')", "secret input", 2000))
                .isInstanceOf(RunnerUnavailableException.class)
                .hasMessageNotContaining("secret");
        assertThat(client.reachable()).isFalse();
    }
}
