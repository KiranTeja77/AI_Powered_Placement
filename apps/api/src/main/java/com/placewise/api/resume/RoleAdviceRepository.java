package com.placewise.api.resume;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface RoleAdviceRepository extends JpaRepository<RoleAdvice, UUID> {}
