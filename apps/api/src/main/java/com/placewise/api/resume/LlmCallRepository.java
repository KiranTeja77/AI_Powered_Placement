package com.placewise.api.resume;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface LlmCallRepository extends JpaRepository<LlmCall, UUID> {

    /** The student's calls since `since`, oldest first, so the limit can say when it lifts. */
    List<LlmCall> findByStudentIdAndCreatedAtGreaterThanEqualOrderByCreatedAtAsc(UUID studentId, Instant since);
}
