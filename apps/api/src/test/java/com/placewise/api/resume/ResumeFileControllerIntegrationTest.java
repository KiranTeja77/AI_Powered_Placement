package com.placewise.api.resume;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.placewise.api.support.AiStub;
import com.placewise.api.support.AiStub.Mode;
import com.placewise.api.support.IntegrationTestBase;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/** Resume file uploads against PostgreSQL and a real directory, with the analyzer replaced by a stub. */
@TestPropertySource(properties = "app.upload.max-files-per-student=3")
class ResumeFileControllerIntegrationTest extends IntegrationTestBase {

    private static final byte[] PDF = "%PDF-1.4 a pretend resume file".getBytes(StandardCharsets.UTF_8);

    @Autowired JsonMapper mapper;
    @Autowired StorageService storage;

    @BeforeEach
    void switchUploadOn() {
        AiStub.SHARED.reset();
        jdbc.update("update feature_flag set enabled = true where key = 'resume.upload'");
    }

    private String student(String email, String rollNo) throws Exception {
        register(email, rollNo);
        return accessTokenFor(email);
    }

    private static <B extends AbstractMockHttpServletRequestBuilder<B>> B auth(B request, String token) {
        return request.header("Authorization", "Bearer " + token);
    }

    private ResultActions upload(String token, String name, byte[] content) throws Exception {
        return mvc.perform(auth(multipart("/api/v1/resumes/files")
                .file(new MockMultipartFile("file", name, "application/pdf", content)), token));
    }

    private String uploadedId(String token) throws Exception {
        String json = upload(token, "My Resume.pdf", PDF).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.file.id");
    }

    private int storedFiles() {
        return jdbc.queryForObject("select count(*) from resume_file", Integer.class);
    }

    @Test
    void uploadReadsTheFileKeepsItAndReturnsTheTextToReview() throws Exception {
        String token = student("up1@college.edu", "21CS950");

        String json = upload(token, "C:\\Users\\asha\\My Resume.pdf", PDF).andExpect(status().isCreated())
                .andExpect(jsonPath("$.file.name").value("My Resume.pdf"))
                .andExpect(jsonPath("$.file.contentType").value("application/pdf"))
                .andExpect(jsonPath("$.file.sizeBytes").value(PDF.length))
                .andExpect(jsonPath("$.file.method").value("ocr"))
                .andExpect(jsonPath("$.file.ocrConfidence").value(72.5))
                .andExpect(jsonPath("$.extraction.text").isNotEmpty())
                .andExpect(jsonPath("$.extraction.method").value("ocr"))
                .andExpect(jsonPath("$.extraction.pageCount").value(1))
                .andExpect(jsonPath("$.extraction.lowConfidenceLines[0].confidence").value(41.0))
                .andReturn().getResponse().getContentAsString();

        // the analyzer was sent the file itself, once
        assertThat(AiStub.SHARED.extractRequests()).singleElement().isEqualTo(PDF);
        // the row names the owner and an opaque key, and the bytes are in storage
        UUID studentId = jdbc.queryForObject("select student_id from resume_file", UUID.class);
        String key = jdbc.queryForObject("select storage_key from resume_file", String.class);
        assertThat(key).startsWith(studentId + "/").doesNotContain("Resume");
        assertThat(storage.read(key)).isEqualTo(PDF);
        // the extracted text is not stored
        assertThat(jdbc.queryForObject("select count(*) from resume_file where original_name like '%Portal%'",
                Integer.class)).isZero();
        assertThat(json).doesNotContain(key);
    }

    @Test
    void theFeatureBeingOffMakesEveryEndpointNotFound() throws Exception {
        String token = student("up2@college.edu", "21CS951");
        String id = uploadedId(token);
        jdbc.update("update feature_flag set enabled = false where key = 'resume.upload'");

        upload(token, "r.pdf", PDF).andExpect(status().isNotFound());
        mvc.perform(auth(get("/api/v1/resumes/files/" + id), token)).andExpect(status().isNotFound());
        mvc.perform(auth(get("/api/v1/resumes/files/" + id + "/download"), token)).andExpect(status().isNotFound());
        mvc.perform(auth(delete("/api/v1/resumes/files/" + id), token)).andExpect(status().isNotFound());
        // pasting text still works
        mvc.perform(auth(post("/api/v1/resumes/analyze"), token).contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("text", AiStub.sampleResume()))))
                .andExpect(status().isCreated());
    }

    @Test
    void aFileTheAnalyzerRefusesIsNotKept() throws Exception {
        String token = student("up3@college.edu", "21CS952");
        AiStub.SHARED.refuseExtract(422, "encrypted_pdf",
                "This PDF is password protected. Save an unprotected copy and upload that.");

        upload(token, "locked.pdf", PDF).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("encrypted_pdf"))
                .andExpect(jsonPath("$.detail").value(
                        "This PDF is password protected. Save an unprotected copy and upload that."));
        assertThat(storedFiles()).isZero();

        AiStub.SHARED.refuseExtract(415, "unsupported_type", "Upload a PDF, a Word (.docx) file or an image.");
        upload(token, "notes.txt", PDF).andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("unsupported_type"));
        assertThat(storedFiles()).isZero();
    }

    @Test
    void anAnalyzerThatIsDownGivesA503AndKeepsNothing() throws Exception {
        String token = student("up4@college.edu", "21CS953");
        AiStub.SHARED.mode(Mode.DROP);

        upload(token, "r.pdf", PDF).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("extraction_unavailable"));
        assertThat(storedFiles()).isZero();
    }

    @Test
    void emptyAndOversizedFilesAreRefusedBeforeTheAnalyzerSeesThem() throws Exception {
        String token = student("up5@college.edu", "21CS954");

        upload(token, "empty.pdf", new byte[0]).andExpect(status().isBadRequest());
        upload(token, "big.pdf", new byte[5 * 1024 * 1024 + 1]).andExpect(status().isContentTooLarge())
                .andExpect(jsonPath("$.code").value("too_large"));
        assertThat(AiStub.SHARED.extractRequests()).isEmpty();
        assertThat(storedFiles()).isZero();
    }

    @Test
    void aStudentCanKeepOnlyAFewFiles() throws Exception {
        String token = student("up6@college.edu", "21CS955");
        for (int i = 0; i < 3; i++) {
            uploadedId(token);
        }
        upload(token, "fourth.pdf", PDF).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("file_limit"));
        assertThat(storedFiles()).isEqualTo(3);
    }

    @Test
    void onlyTheOwnerCanReadDownloadOrDeleteAFile() throws Exception {
        String owner = student("own@college.edu", "21CS956");
        String other = student("oth@college.edu", "21CS957");
        String id = uploadedId(owner);

        mvc.perform(auth(get("/api/v1/resumes/files/" + id + "/download"), owner))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "application/pdf"))
                .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.containsString("attachment")))
                .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.containsString("My Resume.pdf")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));

        // someone else is told the file does not exist, not that it exists and is theirs to be denied
        mvc.perform(auth(get("/api/v1/resumes/files/" + id), other)).andExpect(status().isNotFound());
        mvc.perform(auth(get("/api/v1/resumes/files/" + id + "/download"), other)).andExpect(status().isNotFound());
        mvc.perform(auth(delete("/api/v1/resumes/files/" + id), other)).andExpect(status().isNotFound());
        assertThat(storedFiles()).isEqualTo(1);
        // and a request with no sign-in is refused
        mvc.perform(get("/api/v1/resumes/files/" + id)).andExpect(status().isUnauthorized());
    }

    @Test
    void deletingAFileRemovesItsBytesAndKeepsTheAnalysisMadeFromIt() throws Exception {
        String token = student("del@college.edu", "21CS958");
        String fileId = uploadedId(token);
        String key = jdbc.queryForObject("select storage_key from resume_file", String.class);

        String analysis = mvc.perform(auth(post("/api/v1/resumes/analyze"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("text", AiStub.sampleResume(),
                        "targetRoles", List.of("backend-developer"), "fileId", fileId))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sourceFile.id").value(fileId))
                .andExpect(jsonPath("$.sourceFile.name").value("My Resume.pdf"))
                .andReturn().getResponse().getContentAsString();
        String analysisId = JsonPath.read(analysis, "$.id");

        mvc.perform(auth(delete("/api/v1/resumes/files/" + fileId), token)).andExpect(status().isNoContent());
        assertThat(storedFiles()).isZero();
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> storage.read(key))
                .isInstanceOf(StorageService.StorageException.class);

        mvc.perform(auth(get("/api/v1/resumes/analyses/" + analysisId), token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.text").isNotEmpty())
                .andExpect(jsonPath("$.sourceFile").doesNotExist());
    }

    @Test
    void anAnalysisCannotBeMadeFromSomeoneElsesFile() throws Exception {
        String owner = student("fo@college.edu", "21CS959");
        String thief = student("ft@college.edu", "21CS960");
        String fileId = uploadedId(owner);

        mvc.perform(auth(post("/api/v1/resumes/analyze"), thief).contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("text", AiStub.sampleResume(), "fileId", fileId))))
                .andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("select count(*) from resume_analysis", Integer.class)).isZero();
    }

    @Test
    void anAnalysisFromPastedTextHasNoSourceFile() throws Exception {
        String token = student("paste@college.edu", "21CS961");
        mvc.perform(auth(post("/api/v1/resumes/analyze"), token).contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("text", AiStub.sampleResume()))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sourceFile").doesNotExist());
    }

    @Test
    void staffCannotUploadResumes() throws Exception {
        insertUser("faculty.up@college.edu", "FACULTY", "ACTIVE");
        upload(accessTokenFor("faculty.up@college.edu"), "r.pdf", PDF).andExpect(status().isForbidden());
    }
}
