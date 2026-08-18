package com.shortlink.url;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shortlink.url.application.CreateLinkService;
import com.shortlink.url.application.LinkExpiredException;
import com.shortlink.url.application.LinkNotFoundException;
import com.shortlink.url.application.ResolveLinkService;
import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.domain.ShortLinkStatus;
import com.shortlink.url.infrastructure.http.CreateLinkRequest;
import com.shortlink.url.infrastructure.http.ProblemDetailsAdvice;
import com.shortlink.url.infrastructure.http.UrlController;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class UrlControllerMockMvcTest {
    private MockMvc mvc;
    private CreateLinkService creator;
    private ResolveLinkService resolver;

    @BeforeEach
    void setUp() {
        creator = mock(CreateLinkService.class);
        resolver = mock(ResolveLinkService.class);
        mvc = MockMvcBuilders.standaloneSetup(new UrlController(creator, resolver))
                .setControllerAdvice(new ProblemDetailsAdvice()).build();
    }

    @Test
    void createsWith201AndRedirectsWithoutFollowing() throws Exception {
        Instant expiry = Instant.parse("2026-01-31T00:00:00Z");
        ShortLink link = new ShortLink(UUID.randomUUID(), "Ab12cd34", "https://example.com/a", ShortLinkStatus.ACTIVE,
                Instant.parse("2026-01-01T00:00:00Z"), expiry);
        when(creator.create("https://example.com/a")).thenReturn(link);
        when(resolver.resolve("Ab12cd34")).thenReturn(link);
        ObjectMapper mapper = new ObjectMapper().findAndRegisterModules();

        mvc.perform(post("/api/v1/links").contentType("application/json")
                        .content(mapper.writeValueAsString(new CreateLinkRequest("https://example.com/a"))))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.code").value("Ab12cd34"));
        mvc.perform(get("/Ab12cd34")).andExpect(status().isFound())
                .andExpect(header().string("Location", "https://example.com/a"));
    }

    @Test
    void mapsMissingAndExpiredToProblemDetails() throws Exception {
        when(resolver.resolve("missing")).thenThrow(new LinkNotFoundException());
        mvc.perform(get("/missing")).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("LINK_NOT_FOUND"))
                .andExpect(jsonPath("$.traceId").isNotEmpty());
        when(resolver.resolve("expired")).thenThrow(new LinkExpiredException());
        mvc.perform(get("/expired")).andExpect(status().isGone()).andExpect(jsonPath("$.code").value("LINK_EXPIRED"));
    }
}
