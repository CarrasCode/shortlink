package com.shortlink.url;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shortlink.url.application.CreateLinkService;
import com.shortlink.url.application.LinkExpiredException;
import com.shortlink.url.application.LinkNotFoundException;
import com.shortlink.url.application.InvalidDestinationException;
import com.shortlink.url.application.CodeCollisionExhaustedException;
import com.shortlink.url.application.LinkCreationRateLimitedException;
import com.shortlink.url.application.LinkCreationRateLimitService;
import com.shortlink.url.application.LinkCreationRateLimitUnavailableException;
import com.shortlink.url.application.ExpirationPolicy;
import com.shortlink.url.application.ResolveLinkService;
import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.domain.ShortLinkStatus;
import com.shortlink.url.infrastructure.http.CreateLinkRequest;
import com.shortlink.url.infrastructure.http.ProblemDetailsAdvice;
import com.shortlink.url.infrastructure.http.UrlController;
import com.shortlink.analytics.AnalyticsObserver;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import com.shortlink.gateway.TrustedCaddyClientIpResolver;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.http.MediaType;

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
        when(creator.create("https://example.com/a", null)).thenReturn(link);
        when(resolver.resolve("Ab12cd34")).thenReturn(link);
        ObjectMapper mapper = new ObjectMapper().findAndRegisterModules();

        mvc.perform(post("/api/v1/links").contentType("application/json")
                        .content(mapper.writeValueAsString(new CreateLinkRequest("https://example.com/a"))))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.code").value("Ab12cd34"))
                .andExpect(jsonPath("$.alias").isEmpty())
                .andExpect(jsonPath("$.publicUrl").value("https://shortlink.local/Ab12cd34"));
        mvc.perform(get("/Ab12cd34")).andExpect(status().isFound())
                .andExpect(header().string("Location", "https://example.com/a"));
    }

    @Test
    void requiresAVerifiedAuthenticatedOwnerAndReturnsAliasPublicContract() throws Exception {
        UUID owner = UUID.randomUUID();
        com.shortlink.caller.CallerContext unverified = new com.shortlink.caller.CallerContext() {
            public Optional<UUID> callerId() { return Optional.of(owner); }
            public boolean verified() { return false; }
        };
        mvc = MockMvcBuilders.standaloneSetup(new UrlController(creator, resolver, unverified))
                .setControllerAdvice(new ProblemDetailsAdvice()).build();
        mvc.perform(post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"destination\":\"https://example.com\",\"alias\":\"My-Story\"}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ALIAS_VERIFIED_OWNER_REQUIRED"));

        mvc = MockMvcBuilders.standaloneSetup(new UrlController(creator, resolver))
                .setControllerAdvice(new ProblemDetailsAdvice()).build();
        mvc.perform(post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"destination\":\"https://example.com\",\"alias\":\"My-Story\"}"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("ALIAS_AUTHENTICATION_REQUIRED"));

        com.shortlink.caller.CallerContext verified = () -> Optional.of(owner);
        mvc = MockMvcBuilders.standaloneSetup(new UrlController(creator, resolver, verified))
                .setControllerAdvice(new ProblemDetailsAdvice()).build();
        ShortLink aliasLink = new ShortLink(UUID.randomUUID(), "Ab12cd34", "https://example.com",
                ShortLinkStatus.ACTIVE, Instant.now(), Instant.now().plusSeconds(60), owner, null, null,
                "My-Story", "my-story");
        when(creator.create("https://example.com", owner, "My-Story")).thenReturn(aliasLink);
        mvc.perform(post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"destination\":\"https://example.com\",\"alias\":\"My-Story\"}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.alias").value("My-Story"))
                .andExpect(jsonPath("$.publicUrl").value("https://shortlink.local/r/My-Story"));
    }

    @Test
    void resolvesAliasesCaseInsensitivelyAndHidesMalformedPaths() throws Exception {
        ShortLink link = new ShortLink(UUID.randomUUID(), "Ab12cd34", "https://example.com", ShortLinkStatus.ACTIVE,
                Instant.now(), Instant.now().plusSeconds(60));
        when(resolver.resolveAlias("MY-Story")).thenReturn(link);
        mvc.perform(get("/r/MY-Story")).andExpect(status().isFound())
                .andExpect(header().string("Location", "https://example.com"));
        mvc.perform(get("/r/a/b")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("LINK_NOT_FOUND"));
    }

    @Test
    void mapsStableAliasFailuresWithoutLeakingDetails() throws Exception {
        record Failure(RuntimeException exception, int status, String code) { }
        UUID owner = UUID.randomUUID();
        for (Failure failure : java.util.List.of(
                new Failure(new com.shortlink.url.application.AliasInvalidFormatException(), 400, "ALIAS_INVALID_FORMAT"),
                new Failure(new com.shortlink.url.application.AliasStructurallyForbiddenException(), 422, "ALIAS_STRUCTURALLY_FORBIDDEN"),
                new Failure(new com.shortlink.url.application.AliasCanonicalConflictException(), 409, "ALIAS_CANONICAL_CONFLICT"),
                new Failure(new com.shortlink.url.application.AliasPersistenceUnavailableException(new RuntimeException("secret")), 503, "ALIAS_PERSISTENCE_UNAVAILABLE"),
                new Failure(new com.shortlink.url.application.AliasPersistenceFailureException(new RuntimeException("secret")), 500, "ALIAS_PERSISTENCE_FAILURE"))) {
            creator = mock(CreateLinkService.class);
            resolver = mock(ResolveLinkService.class);
            when(creator.create("https://example.com", owner, "bad")).thenThrow(failure.exception());
            mvc = MockMvcBuilders.standaloneSetup(new UrlController(creator, resolver, () -> Optional.of(owner)))
                    .setControllerAdvice(new ProblemDetailsAdvice()).build();
            mvc.perform(post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"destination\":\"https://example.com\",\"alias\":\"bad\"}"))
                    .andExpect(status().is(failure.status()))
                    .andExpect(jsonPath("$.code").value(failure.code()))
                    .andExpect(jsonPath("$.detail").value("The request is invalid"))
                    .andExpect(jsonPath("$.traceId").isNotEmpty());
        }
    }

    @Test void authenticatedCreationStillAssignsCaller() throws Exception {
        UUID owner=UUID.randomUUID(); creator=mock(CreateLinkService.class); resolver=mock(ResolveLinkService.class);
        mvc=MockMvcBuilders.standaloneSetup(new UrlController(creator,resolver,()->Optional.of(owner))).build();
        when(creator.create("https://example.com/a",owner)).thenReturn(new ShortLink(UUID.randomUUID(),"Ab12cd34","https://example.com/a",ShortLinkStatus.ACTIVE,Instant.now(),Instant.now().plusSeconds(60)));
        mvc.perform(post("/api/v1/links").contentType("application/json").content("{\"destination\":\"https://example.com/a\"}"))
                .andExpect(status().isCreated()); verify(creator).create("https://example.com/a",owner);
    }

    @Test
    void acceptsAllowlistedExpirationForVerifiedOwnerAndReturnsNullableExpiry() throws Exception {
        UUID owner = UUID.randomUUID();
        mvc = MockMvcBuilders.standaloneSetup(new UrlController(creator, resolver, () -> Optional.of(owner)))
                .setControllerAdvice(new ProblemDetailsAdvice()).build();
        ShortLink permanent = new ShortLink(UUID.randomUUID(), "Ab12cd34", "https://example.com",
                ShortLinkStatus.ACTIVE, Instant.now(), null, owner);
        when(creator.create("https://example.com", owner, null, ExpirationPolicy.NEVER)).thenReturn(permanent);

        mvc.perform(post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"destination\":\"https://example.com\",\"expirationPolicy\":\"NEVER\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.expiresAt").isEmpty());
        verify(creator).create("https://example.com", owner, null, ExpirationPolicy.NEVER);
    }

    @Test
    void rejectsExpirationSelectionForAnonymousAndUnverifiedCallers() throws Exception {
        mvc.perform(post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"destination\":\"https://example.com\",\"expirationPolicy\":\"ONE_DAY\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("EXPIRATION_AUTHENTICATION_REQUIRED"))
                .andExpect(jsonPath("$.detail").value("The request is invalid"));

        UUID owner = UUID.randomUUID();
        com.shortlink.caller.CallerContext unverified = new com.shortlink.caller.CallerContext() {
            public Optional<UUID> callerId() { return Optional.of(owner); }
            public boolean verified() { return false; }
        };
        mvc = MockMvcBuilders.standaloneSetup(new UrlController(creator, resolver, unverified))
                .setControllerAdvice(new ProblemDetailsAdvice()).build();
        mvc.perform(post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"destination\":\"https://example.com\",\"expirationPolicy\":\"ONE_DAY\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("EXPIRATION_VERIFIED_OWNER_REQUIRED"))
                .andExpect(jsonPath("$.detail").value("The request is invalid"));
        verifyNoInteractions(creator);
    }

    @Test
    void rejectsValuesOutsideTheExpirationAllowlistWithoutLeakingDetails() throws Exception {
        UUID owner = UUID.randomUUID();
        mvc = MockMvcBuilders.standaloneSetup(new UrlController(creator, resolver, () -> Optional.of(owner)))
                .setControllerAdvice(new ProblemDetailsAdvice()).build();

        mvc.perform(post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"destination\":\"https://example.com\",\"expirationPolicy\":\"365_DAYS\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_EXPIRATION_POLICY"))
                .andExpect(jsonPath("$.detail").value("The request is invalid"));
        verifyNoInteractions(creator);
    }

    @Test
    void rendersGenericHtmlForMissingGeneratedCodesAndAliases() throws Exception {
        when(resolver.resolve("missing")).thenThrow(new LinkNotFoundException());
        when(resolver.resolveAlias("missing-alias")).thenThrow(new LinkNotFoundException());

        for (String path : java.util.List.of("/missing", "/r/missing-alias")) {
            mvc.perform(get(path).accept(MediaType.TEXT_HTML))
                    .andExpect(status().isNotFound())
                    .andExpect(content().contentType(MediaType.TEXT_HTML))
                    .andExpect(content().string(containsString("<html lang=\"es\">")))
                    .andExpect(content().string(containsString("Este enlace no está disponible.")))
                    .andExpect(content().string(containsString("aria-label=\"Inicio de curtu\"")))
                    .andExpect(content().string(not(containsString("LINK_NOT_FOUND"))))
                    .andExpect(content().string(not(containsString("BLOCKED"))))
                    .andExpect(content().string(not(containsString("MALWARE"))))
                    .andExpect(content().string(not(containsString("deleted"))))
                    .andExpect(content().string(not(containsString("provider"))));
        }
    }

    @Test
    void keepsProblemDetailsForMissingLinksWithoutExplicitHtmlAcceptance() throws Exception {
        when(resolver.resolve("missing")).thenThrow(new LinkNotFoundException());

        mvc.perform(get("/missing").accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isNotFound())
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("LINK_NOT_FOUND"))
                .andExpect(jsonPath("$.traceId").isNotEmpty())
                .andExpect(content().string(not(containsString("BLOCKED"))))
                .andExpect(content().string(not(containsString("MALWARE"))));
        mvc.perform(get("/missing")).andExpect(status().isNotFound())
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("LINK_NOT_FOUND"))
                .andExpect(jsonPath("$.traceId").isNotEmpty());
    }

    @Test
    void mapsExpiredToProblemDetails() throws Exception {
        when(resolver.resolve("expired")).thenThrow(new LinkExpiredException());
        mvc.perform(get("/expired")).andExpect(status().isGone()).andExpect(jsonPath("$.code").value("LINK_EXPIRED"));
    }

    @Test
    void mapsBadRequestAndServiceUnavailableToProblemDetails() throws Exception {
        ObjectMapper mapper = new ObjectMapper().findAndRegisterModules();
        when(creator.create("bad", null)).thenThrow(new InvalidDestinationException());
        mvc.perform(post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new CreateLinkRequest("bad"))))
                .andExpect(status().isBadRequest()).andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("INVALID_DESTINATION"))
                .andExpect(jsonPath("$.traceId").isNotEmpty());

        when(creator.create("https://example.com", null)).thenThrow(new CodeCollisionExhaustedException());
        mvc.perform(post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new CreateLinkRequest("https://example.com"))))
                .andExpect(status().isServiceUnavailable())
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("CODE_COLLISION_EXHAUSTED"))
                .andExpect(jsonPath("$.traceId").isNotEmpty());
    }

    @Test
    void lookupIsCaseSensitive() throws Exception {
        when(resolver.resolve("Ab12cd34")).thenReturn(new ShortLink(UUID.randomUUID(), "Ab12cd34",
                "https://example.com", ShortLinkStatus.ACTIVE, Instant.now(), Instant.now().plusSeconds(60)));
        when(resolver.resolve("ab12cd34")).thenThrow(new LinkNotFoundException());

        mvc.perform(get("/Ab12cd34")).andExpect(status().isFound());
        mvc.perform(get("/ab12cd34")).andExpect(status().isNotFound());
    }

    @Test
    void observesGeneratedAndAlias302WithoutChangingRedirectOnObserverFailure() throws Exception {
        AnalyticsObserver observer = mock(AnalyticsObserver.class);
        UUID owner = UUID.randomUUID();
        ShortLink link = new ShortLink(UUID.randomUUID(), "Ab12cd34", "https://example.com",
                ShortLinkStatus.ACTIVE, Instant.now(), Instant.now().plusSeconds(60), owner, null, null,
                "My-Story", "my-story");
        when(resolver.resolve("Ab12cd34")).thenReturn(link);
        when(resolver.resolveAlias("My-Story")).thenReturn(link);
        org.mockito.Mockito.doThrow(new RuntimeException("observer unavailable")).when(observer)
                .offer(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any(),
                        org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any());
        mvc = MockMvcBuilders.standaloneSetup(new UrlController(creator, resolver, () -> Optional.of(owner),
                        new com.shortlink.url.infrastructure.configuration.UrlProperties(
                                java.time.Duration.ofDays(30), "https://shortlink.local"), observer))
                .setControllerAdvice(new ProblemDetailsAdvice()).build();

        mvc.perform(get("/Ab12cd34")).andExpect(status().isFound())
                .andExpect(header().string("Location", "https://example.com"));
        mvc.perform(get("/r/My-Story")).andExpect(status().isFound())
                .andExpect(header().string("Location", "https://example.com"));
        verify(observer, org.mockito.Mockito.times(2)).offer(org.mockito.ArgumentMatchers.same(link),
                org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any(),
                org.mockito.ArgumentMatchers.any());
    }

    @Test
    void enforcesRateLimitBeforeAliasValidationAndReturnsPrivate429() throws Exception {
        LinkCreationRateLimitService limits = mock(LinkCreationRateLimitService.class);
        doThrow(new LinkCreationRateLimitedException(9)).when(limits).enforce(null, "192.0.2.1");
        mvc = MockMvcBuilders.standaloneSetup(new UrlController(creator, resolver, () -> Optional.empty(),
                        new com.shortlink.url.infrastructure.configuration.UrlProperties(
                                java.time.Duration.ofDays(30), "https://shortlink.local"),
                        (link, peer, userAgent, clientIp) -> { }, limits,
                        new TrustedCaddyClientIpResolver(java.util.Set.of("10.0.0.5"))))
                .setControllerAdvice(new ProblemDetailsAdvice()).build();

        mvc.perform(post("/api/v1/links").with(request -> { request.setRemoteAddr("192.0.2.1"); return request; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"destination\":\"bad\",\"alias\":\"bad\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "9"))
                .andExpect(jsonPath("$.code").value("LINK_CREATION_RATE_LIMITED"))
                .andExpect(jsonPath("$.traceId").isNotEmpty())
                .andExpect(jsonPath("$.detail").value("The request is invalid"))
                .andExpect(content().string(not(containsString("192.0.2.1"))));
        verifyNoInteractions(creator);
    }

    @Test
    void mapsQuotaStorageFailureToFailClosed503() throws Exception {
        LinkCreationRateLimitService limits = mock(LinkCreationRateLimitService.class);
        doThrow(new LinkCreationRateLimitUnavailableException(new RuntimeException("secret")))
                .when(limits).enforce(null, "192.0.2.1");
        mvc = MockMvcBuilders.standaloneSetup(new UrlController(creator, resolver, () -> Optional.empty(),
                        new com.shortlink.url.infrastructure.configuration.UrlProperties(
                                java.time.Duration.ofDays(30), "https://shortlink.local"),
                        (link, peer, userAgent, clientIp) -> { }, limits,
                        new TrustedCaddyClientIpResolver(java.util.Set.of())))
                .setControllerAdvice(new ProblemDetailsAdvice()).build();

        mvc.perform(post("/api/v1/links").with(request -> { request.setRemoteAddr("192.0.2.1"); return request; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"destination\":\"https://example.com\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("LINK_CREATION_RATE_LIMIT_UNAVAILABLE"))
                .andExpect(jsonPath("$.detail").value("The request is invalid"));
        verifyNoInteractions(creator);
    }
}
