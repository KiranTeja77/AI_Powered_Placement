package com.placewise.api.admin;

import com.placewise.api.admin.AdminDtos.DepartmentCount;
import com.placewise.api.admin.AdminDtos.RecentSignIn;
import com.placewise.api.admin.AdminDtos.SignInDay;
import com.placewise.api.admin.AdminDtos.SignupWeek;
import com.placewise.api.feature.RequiresFeature;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Numbers behind the admin charts. The security configuration restricts the whole path to admins. */
@RestController
@RequestMapping("/api/v1/admin/stats")
@RequiresFeature("admin.charts")
class AdminStatsController {

    private final AdminStatsService stats;

    AdminStatsController(AdminStatsService stats) {
        this.stats = stats;
    }

    @GetMapping("/signups")
    List<SignupWeek> signups(@RequestParam(defaultValue = "12") @Min(1) @Max(52) int weeks) {
        return stats.signups(weeks);
    }

    @GetMapping("/departments")
    List<DepartmentCount> departments() {
        return stats.departments();
    }

    @GetMapping("/sign-ins")
    List<SignInDay> signIns(@RequestParam(defaultValue = "30") @Min(1) @Max(90) int days) {
        return stats.signIns(days);
    }

    @GetMapping("/recent-sign-ins")
    List<RecentSignIn> recentSignIns(@RequestParam(defaultValue = "5") @Min(1) @Max(20) int limit) {
        return stats.recentSignIns(limit);
    }
}
