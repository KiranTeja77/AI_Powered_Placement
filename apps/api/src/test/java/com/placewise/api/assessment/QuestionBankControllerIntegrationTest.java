package com.placewise.api.assessment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** The faculty question bank against PostgreSQL: seeding, access, validation and ownership. */
class QuestionBankControllerIntegrationTest extends AssessmentTestBase {

    @Test
    void theStarterBankHasAboutAHundredAndFiftyOriginalQuestionsMarkedSeed() throws Exception {
        getAs("/api/v1/faculty/questions?size=1&source=seed", faculty).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(150));
        Integer unapproved = jdbc.queryForObject("select count(*) from question where source = 'seed' and status <> 'approved'",
                Integer.class);
        assertThat(unapproved).isZero();
        // every branch and the three aptitude areas are there
        List<String> topics = jdbc.queryForList("select distinct topic from question where source = 'seed'", String.class);
        assertThat(topics).contains("Quantitative aptitude", "Logical reasoning", "Verbal ability",
                "Data structures and algorithms", "Database management", "Operating systems", "Computer networks",
                "Object-oriented programming", "Digital electronics", "Electrical machines", "Thermodynamics",
                "Concrete technology");
        // a choice question has exactly one right option unless it is multiple choice
        Integer broken = jdbc.queryForObject("""
                select count(*) from question where type = 'mcq_single'
                and jsonb_array_length(jsonb_path_query_array(options, '$[*] ? (@.correct == true)')) <> 1""",
                Integer.class);
        assertThat(broken).isZero();
    }

    @Test
    void filtersNarrowTheList() throws Exception {
        getAs("/api/v1/faculty/questions?type=numeric&difficulty=easy&size=100", faculty).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].type", org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.is("numeric"))));
        getAs("/api/v1/faculty/questions?search=Carnot", faculty).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));
        getAs("/api/v1/faculty/questions?topic=circuits&size=100", faculty)
                .andExpect(jsonPath("$.totalItems").value(5));
    }

    @Test
    void aTeacherWritesAQuestionAndCanChangeItAndOthersCannot() throws Exception {
        String id = createQuestion(faculty, singleChoice("My topic", "2"));
        getAs("/api/v1/faculty/questions/" + id, faculty).andExpect(status().isOk())
                .andExpect(jsonPath("$.editable").value(true)).andExpect(jsonPath("$.status").value("approved"))
                .andExpect(jsonPath("$.source").value("faculty")).andExpect(jsonPath("$.options.length()").value(3));

        Map<String, Object> changed = new HashMap<>(singleChoice("My topic", "3"));
        putBody("/api/v1/faculty/questions/" + id, faculty, changed).andExpect(status().isOk())
                .andExpect(jsonPath("$.marks").value(3));
        putBody("/api/v1/faculty/questions/" + id, otherFaculty, changed).andExpect(status().isForbidden());
        mvc.perform(as(delete("/api/v1/faculty/questions/" + id), otherFaculty)).andExpect(status().isForbidden());
        // the other teacher can read it, since the bank is shared
        getAs("/api/v1/faculty/questions/" + id, otherFaculty).andExpect(jsonPath("$.editable").value(false));
        mvc.perform(as(delete("/api/v1/faculty/questions/" + id), faculty)).andExpect(status().isNoContent());
        getAs("/api/v1/faculty/questions/" + id, faculty).andExpect(status().isNotFound());
    }

    @Test
    void starterQuestionsCannotBeChangedOrDeleted() throws Exception {
        String seedId = jdbc.queryForObject("select id::text from question where source = 'seed' limit 1", String.class);
        putBody("/api/v1/faculty/questions/" + seedId, faculty, singleChoice("x", "1")).andExpect(status().isForbidden());
        mvc.perform(as(delete("/api/v1/faculty/questions/" + seedId), faculty)).andExpect(status().isForbidden());
    }

    @Test
    void eachTypeIsValidatedOnTheServer() throws Exception {
        Map<String, Object> noCorrect = new HashMap<>(singleChoice("t", "1"));
        noCorrect.put("options", List.of(Map.of("text", "A", "correct", false), Map.of("text", "B", "correct", false)));
        postBody("/api/v1/faculty/questions", faculty, noCorrect).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.options").exists());

        Map<String, Object> duplicate = new HashMap<>(singleChoice("t", "1"));
        duplicate.put("options", List.of(Map.of("text", "Same", "correct", true), Map.of("text", "same", "correct", false)));
        postBody("/api/v1/faculty/questions", faculty, duplicate).andExpect(status().isBadRequest());

        Map<String, Object> noNumber = new HashMap<>(numeric("t", "1"));
        noNumber.remove("numericAnswer");
        postBody("/api/v1/faculty/questions", faculty, noNumber).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.numericAnswer").exists());

        Map<String, Object> noAccepted = new HashMap<>(shortAnswer("t", "1"));
        noAccepted.put("acceptedAnswers", List.of("  "));
        postBody("/api/v1/faculty/questions", faculty, noAccepted).andExpect(status().isBadRequest());

        Map<String, Object> tooManyMarks = new HashMap<>(singleChoice("t", "101"));
        postBody("/api/v1/faculty/questions", faculty, tooManyMarks).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.marks").exists());

        Map<String, Object> badType = new HashMap<>(singleChoice("t", "1"));
        badType.put("type", "essay");
        postBody("/api/v1/faculty/questions", faculty, badType).andExpect(status().isBadRequest());
    }

    @Test
    void onlyFacultyReachTheBankAndOnlyWhileItsFlagIsOn() throws Exception {
        String studentToken = student("s1@college.edu", "21CS001");
        getAs("/api/v1/faculty/questions", studentToken).andExpect(status().isForbidden());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/faculty/questions"))
                .andExpect(status().isUnauthorized());

        jdbc.update("UPDATE feature_flag SET enabled = false WHERE key = 'assessments.question_bank'");
        getAs("/api/v1/faculty/questions", faculty).andExpect(status().isNotFound());
    }
}
