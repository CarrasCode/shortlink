package com.shortlink.reputation;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

import com.shortlink.reputation.infrastructure.configuration.ReputationMaintenanceProperties;
import com.shortlink.reputation.infrastructure.persistence.JdbcMaintenanceCommandService;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;

class MaintenanceCommandTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
    private final JdbcMaintenanceCommandService service = new JdbcMaintenanceCommandService(jdbc, transactions,
            new ReputationMaintenanceProperties(true, "maintainer"));
    private final UUID target = UUID.randomUUID();

    @Test void rejectsUnknownActionWithoutDatabaseMutation() {
        assertThatThrownBy(() -> service.execute("delete", target.toString(), "maintainer", "reason"))
                .hasMessage("maintenance command rejected");
        verifyNoInteractions(jdbc, transactions);
    }

    @Test void rejectsMalformedTargetUnauthorizedActorAndUnsafeReasonWithoutMutation() {
        assertThatThrownBy(() -> service.execute("approve", "not-a-uuid", "maintainer", "reason"))
                .hasMessage("maintenance command rejected");
        assertThatThrownBy(() -> service.execute("approve", target.toString(), "other", "reason"))
                .hasMessage("maintenance command rejected");
        assertThatThrownBy(() -> service.execute("approve", target.toString(), "maintainer", " "))
                .hasMessage("maintenance command rejected");
        assertThatThrownBy(() -> service.execute("approve", target.toString(), "maintainer", "line\nsecret"))
                .hasMessage("maintenance command rejected");
        assertThatThrownBy(() -> service.execute("approve", target.toString(), "maintainer", "x".repeat(501)))
                .hasMessage("maintenance command rejected");
        verifyNoInteractions(jdbc, transactions);
    }
}
