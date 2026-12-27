package com.placewise.api.resume;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface ResumeFileRepository extends JpaRepository<ResumeFile, UUID> {

    Optional<ResumeFile> findByIdAndStudentId(UUID id, UUID studentId);

    long countByStudentId(UUID studentId);

    /** Files uploaded before the cutoff that no analysis was made from. */
    @Query("""
            select f from ResumeFile f
            where f.createdAt < :cutoff
              and not exists (select 1 from ResumeAnalysis a where a.resumeFileId = f.id)
            """)
    List<ResumeFile> findUnusedBefore(@Param("cutoff") Instant cutoff);
}
