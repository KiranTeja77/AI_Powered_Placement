package com.placewise.api.resume;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface ResumeFileRepository extends JpaRepository<ResumeFile, UUID> {

    Optional<ResumeFile> findByIdAndStudentId(UUID id, UUID studentId);

    long countByStudentId(UUID studentId);
}
