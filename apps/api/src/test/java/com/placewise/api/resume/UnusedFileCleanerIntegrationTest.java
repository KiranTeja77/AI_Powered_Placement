package com.placewise.api.resume;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.placewise.api.support.AiStub;
import com.placewise.api.support.IntegrationTestBase;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import tools.jackson.databind.json.JsonMapper;

/** The daily clean-up removes old uploads that were never analyzed, and nothing else. */
class UnusedFileCleanerIntegrationTest extends IntegrationTestBase {

    private static final byte[] PDF = "%PDF-1.4 a pretend resume file".getBytes(StandardCharsets.UTF_8);

    @Autowired JsonMapper mapper;
    @Autowired StorageService storage;
    @Autowired UnusedFileCleaner cleaner;

    @BeforeEach
    void switchUploadOn() {
        AiStub.SHARED.reset();
        jdbc.update("update feature_flag set enabled = true where key = 'resume.upload'");
    }

    private String upload(String token) throws Exception {
        String json = mvc.perform(multipart("/api/v1/resumes/files")
                .file(new MockMultipartFile("file", "cv.pdf", "application/pdf", PDF))
                .header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.file.id");
    }

    private void analyzeFrom(String token, String fileId) throws Exception {
        mvc.perform(post("/api/v1/resumes/analyze").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("text", AiStub.sampleResume(),
                        "targetRoles", List.of("backend-developer"), "fileId", fileId))))
                .andExpect(status().isCreated());
    }

    private void makeOld(String fileId, int days) {
        jdbc.update("update resume_file set created_at = now() - make_interval(days => ?) where id = ?::uuid",
                days, fileId);
    }

    private boolean stored(String fileId) {
        Integer rows = jdbc.queryForObject("select count(*) from resume_file where id = ?::uuid", Integer.class,
                fileId);
        return rows != null && rows == 1;
    }

    private boolean hasBytes(String key) {
        try {
            storage.read(key);
            return true;
        } catch (StorageService.StorageException e) {
            return false;
        }
    }

    private String keyOf(String fileId) {
        return jdbc.queryForObject("select storage_key from resume_file where id = ?::uuid", String.class, fileId);
    }

    @Test
    void removesOldFilesThatNoAnalysisUsesAndKeepsEverythingElse() throws Exception {
        register("clean@college.edu", "21CS970");
        String token = accessTokenFor("clean@college.edu");

        String oldUnused = upload(token);
        String oldUsed = upload(token);
        String recentUnused = upload(token);
        analyzeFrom(token, oldUsed);
        makeOld(oldUnused, 8);
        makeOld(oldUsed, 30);
        makeOld(recentUnused, 3);
        String removedKey = keyOf(oldUnused);
        String keptKey = keyOf(oldUsed);

        assertThat(cleaner.purge()).isEqualTo(1);

        assertThat(stored(oldUnused)).as("old and never analyzed").isFalse();
        assertThat(hasBytes(removedKey)).as("its bytes").isFalse();
        assertThat(stored(oldUsed)).as("old but an analysis was made from it").isTrue();
        assertThat(hasBytes(keptKey)).isTrue();
        assertThat(stored(recentUnused)).as("not yet a week old").isTrue();
    }

    @Test
    void aSecondRunWithNothingLeftToRemoveDoesNothing() throws Exception {
        register("clean2@college.edu", "21CS971");
        String token = accessTokenFor("clean2@college.edu");
        String file = upload(token);

        assertThat(cleaner.purge()).isZero();
        assertThat(stored(file)).isTrue();
        makeOld(file, 10);
        assertThat(cleaner.purge()).isEqualTo(1);
        assertThat(cleaner.purge()).isZero();
    }
}
