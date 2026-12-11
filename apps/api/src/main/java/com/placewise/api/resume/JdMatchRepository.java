package com.placewise.api.resume;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface JdMatchRepository extends JpaRepository<JdMatch, UUID> {

    List<JdMatch> findTop50ByAnalysisIdOrderByCreatedAtDescIdDesc(UUID analysisId);

    Optional<JdMatch> findByIdAndAnalysisId(UUID id, UUID analysisId);
}
