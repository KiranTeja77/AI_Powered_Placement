package com.placewise.api.common;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Switches on {@code @Scheduled} jobs, such as the daily clean-up of unused uploaded files. */
@Configuration
@EnableScheduling
class SchedulingConfig {}
