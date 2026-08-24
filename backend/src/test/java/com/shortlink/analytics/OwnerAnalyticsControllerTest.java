package com.shortlink.analytics;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.shortlink.caller.CallerContext;
import com.shortlink.url.infrastructure.http.ProblemDetailsAdvice;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class OwnerAnalyticsControllerTest {
    @Test
    void exposesOnlyTheOwnerAnalyticsSurfaceAndGenericReadFailure() throws Exception {
        UUID owner = UUID.randomUUID();
        var service = mock(OwnerAnalyticsService.class);
        when(service.read(owner, "Ab12")).thenReturn(new OwnerAnalyticsResponse(1, List.of(), Map.of(),
                Map.of(AnalyticsObservation.BOT_IDENTIFIED, 1L), LocalDate.of(2025, 1, 1),
                Instant.parse("2026-01-10T11:59:00Z"), false));
        when(service.readOwner(owner)).thenReturn(new OwnerAnalyticsResponse(3, List.of(), Map.of(),
                Map.of(AnalyticsObservation.BOT_IDENTIFIED, 1L), LocalDate.of(2025, 1, 1),
                Instant.parse("2026-01-10T11:59:00Z"), false));
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new OwnerAnalyticsController(service, ( ) -> Optional.of(owner)))
                .setControllerAdvice(new ProblemDetailsAdvice()).build();

        mvc.perform(get("/api/v1/me/links/Ab12/analytics")).andExpect(status().isOk())
                .andExpect(jsonPath("$.lifetimeTotal").value(1));
        mvc.perform(get("/api/v1/me/analytics")).andExpect(status().isOk())
                .andExpect(jsonPath("$.lifetimeTotal").value(3));
        doThrow(new AnalyticsReadUnavailableException()).when(service).read(owner, "broken");
        mvc.perform(get("/api/v1/me/links/broken/analytics")).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("ANALYTICS_UNAVAILABLE"));
        verify(service).read(owner, "Ab12");
        verify(service).readOwner(owner);
    }
}
