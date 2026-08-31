package com.shortlink.url.infrastructure.http;

import com.shortlink.url.application.CreateLinkService;
import com.shortlink.url.application.ResolveLinkService;
import com.shortlink.url.application.AliasAuthenticationRequiredException;
import com.shortlink.url.application.AliasVerifiedOwnerRequiredException;
import com.shortlink.url.application.ExpirationAuthenticationRequiredException;
import com.shortlink.url.application.ExpirationPolicy;
import com.shortlink.url.application.ExpirationVerifiedOwnerRequiredException;
import com.shortlink.url.application.LinkCreationRateLimitService;
import com.shortlink.url.application.LinkCreationRateLimitUnavailableException;
import com.shortlink.gateway.TrustedCaddyClientIpResolver;
import com.shortlink.caller.CallerContext;
import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.infrastructure.configuration.UrlProperties;
import com.shortlink.analytics.AnalyticsObserver;
import java.time.Duration;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.beans.factory.annotation.Autowired;
import jakarta.servlet.http.HttpServletRequest;

@RestController
@RequestMapping
public class UrlController {
    private final CreateLinkService creator;
    private final ResolveLinkService resolver;
    private final CallerContext caller;
    private final UrlProperties properties;
    private final AnalyticsObserver observer;
    private final LinkCreationRateLimitService rateLimit;
    private final TrustedCaddyClientIpResolver clientIpResolver;

    @Autowired
    public UrlController(CreateLinkService creator, ResolveLinkService resolver, CallerContext caller,
                         UrlProperties properties, AnalyticsObserver observer,
                         LinkCreationRateLimitService rateLimit,
                         TrustedCaddyClientIpResolver clientIpResolver) {
        this.creator = creator;
        this.resolver = resolver;
        this.caller = caller;
        this.properties = properties;
        this.observer = observer;
        this.rateLimit = rateLimit;
        this.clientIpResolver = clientIpResolver;
    }

    public UrlController(CreateLinkService creator, ResolveLinkService resolver, CallerContext caller,
                         UrlProperties properties) {
        this(creator, resolver, caller, properties, (link, peer, userAgent, clientIp) -> { },
                null, new TrustedCaddyClientIpResolver(java.util.Set.of()));
    }

    public UrlController(CreateLinkService creator, ResolveLinkService resolver, CallerContext caller,
                         UrlProperties properties, AnalyticsObserver observer) {
        this(creator, resolver, caller, properties, observer, null,
                new TrustedCaddyClientIpResolver(java.util.Set.of()));
    }

    public UrlController(CreateLinkService creator, ResolveLinkService resolver, CallerContext caller) {
        this(creator, resolver, caller, new UrlProperties(Duration.ofDays(30), "https://shortlink.local"));
    }

    public UrlController(CreateLinkService creator, ResolveLinkService resolver) {
        this(creator, resolver, () -> java.util.Optional.empty());
    }

    public UrlController(CreateLinkService creator, ResolveLinkService resolver, CallerContext caller,
                         UrlProperties properties, AnalyticsObserver observer,
                         LinkCreationRateLimitService rateLimit) {
        this(creator, resolver, caller, properties, observer, rateLimit,
                new TrustedCaddyClientIpResolver(java.util.Set.of()));
    }

    @PostMapping("/api/v1/links")
    public ResponseEntity<CreateLinkResponse> create(@RequestBody CreateLinkRequest request,
                                                     HttpServletRequest httpRequest) {
        java.util.UUID owner = caller.callerId().orElse(null);
        String effectiveIp = clientIpResolver.resolveOrRemote(httpRequest.getRemoteAddr(),
                        httpRequest.getHeader("X-ShortLink-Client-IP"))
                .orElseThrow(() -> new LinkCreationRateLimitUnavailableException(
                        new IllegalArgumentException("remote address is not a valid IP literal")));
        if (rateLimit != null) rateLimit.enforce(owner, effectiveIp);
        if (request.alias() != null) {
            if (owner == null) throw new AliasAuthenticationRequiredException();
            if (!caller.verified()) throw new AliasVerifiedOwnerRequiredException();
        }
        ExpirationPolicy expirationPolicy = null;
        if (request.expirationPolicy() != null) {
            if (owner == null) throw new ExpirationAuthenticationRequiredException();
            if (!caller.verified()) throw new ExpirationVerifiedOwnerRequiredException();
            expirationPolicy = ExpirationPolicy.fromRequestValue(request.expirationPolicy());
        }
        ShortLink link = expirationPolicy != null
                ? creator.create(request.destination(), owner, request.alias(), expirationPolicy)
                : request.alias() == null
                        ? creator.create(request.destination(), owner)
                        : creator.create(request.destination(), owner, request.alias());
        String path = link.aliasDisplay() == null ? "/" + link.code() : "/r/" + link.aliasDisplay();
        return ResponseEntity.status(201).body(new CreateLinkResponse(
                link.code(), link.expiresAt(), link.aliasDisplay(), properties.publicOrigin() + path));
    }

    @GetMapping("/{code}")
    public ResponseEntity<Void> redirect(@PathVariable String code, HttpServletRequest request) {
        ShortLink link = resolver.resolve(code);
        ResponseEntity<Void> response = ResponseEntity.status(302).location(java.net.URI.create(link.destination())).build();
        observe(link, request);
        return response;
    }

    @GetMapping("/r/{alias}")
    public ResponseEntity<Void> redirectAlias(@PathVariable String alias, HttpServletRequest request) {
        ShortLink link = resolver.resolveAlias(alias);
        ResponseEntity<Void> response = ResponseEntity.status(302).location(java.net.URI.create(link.destination())).build();
        observe(link, request);
        return response;
    }

    private void observe(ShortLink link, HttpServletRequest request) {
        try {
            observer.offer(link, request.getRemoteAddr(), request.getHeader("User-Agent"),
                    request.getHeader("X-ShortLink-Client-IP"));
        } catch (RuntimeException ignored) {
            // Analytics is strictly best effort and cannot affect the public redirect.
        }
    }

    @GetMapping("/r/**")
    public ResponseEntity<Void> rejectMalformedAliasPath() {
        throw new com.shortlink.url.application.LinkNotFoundException();
    }
}
