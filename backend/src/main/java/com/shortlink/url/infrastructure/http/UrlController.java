package com.shortlink.url.infrastructure.http;

import com.shortlink.url.application.CreateLinkService;
import com.shortlink.url.application.ResolveLinkService;
import com.shortlink.url.application.AliasAuthenticationRequiredException;
import com.shortlink.url.application.AliasVerifiedOwnerRequiredException;
import com.shortlink.caller.CallerContext;
import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.infrastructure.configuration.UrlProperties;
import java.time.Duration;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.beans.factory.annotation.Autowired;

@RestController
@RequestMapping
public class UrlController {
    private final CreateLinkService creator;
    private final ResolveLinkService resolver;
    private final CallerContext caller;
    private final UrlProperties properties;

    @Autowired
    public UrlController(CreateLinkService creator, ResolveLinkService resolver, CallerContext caller,
                         UrlProperties properties) {
        this.creator = creator;
        this.resolver = resolver;
        this.caller = caller;
        this.properties = properties;
    }

    public UrlController(CreateLinkService creator, ResolveLinkService resolver, CallerContext caller) {
        this(creator, resolver, caller, new UrlProperties(Duration.ofDays(30), "https://shortlink.local"));
    }

    public UrlController(CreateLinkService creator, ResolveLinkService resolver) {
        this(creator, resolver, () -> java.util.Optional.empty());
    }

    @PostMapping("/api/v1/links")
    public ResponseEntity<CreateLinkResponse> create(@RequestBody CreateLinkRequest request) {
        java.util.UUID owner = caller.callerId().orElse(null);
        if (request.alias() != null) {
            if (owner == null) throw new AliasAuthenticationRequiredException();
            if (!caller.verified()) throw new AliasVerifiedOwnerRequiredException();
        }
        ShortLink link = request.alias() == null
                ? creator.create(request.destination(), owner)
                : creator.create(request.destination(), owner, request.alias());
        String path = link.aliasDisplay() == null ? "/" + link.code() : "/r/" + link.aliasDisplay();
        return ResponseEntity.status(201).body(new CreateLinkResponse(
                link.code(), link.expiresAt(), link.aliasDisplay(), properties.publicOrigin() + path));
    }

    @GetMapping("/{code}")
    public ResponseEntity<Void> redirect(@PathVariable String code) {
        ShortLink link = resolver.resolve(code);
        return ResponseEntity.status(302).location(java.net.URI.create(link.destination())).build();
    }

    @GetMapping("/r/{alias}")
    public ResponseEntity<Void> redirectAlias(@PathVariable String alias) {
        ShortLink link = resolver.resolveAlias(alias);
        return ResponseEntity.status(302).location(java.net.URI.create(link.destination())).build();
    }

    @GetMapping("/r/**")
    public ResponseEntity<Void> rejectMalformedAliasPath() {
        throw new com.shortlink.url.application.LinkNotFoundException();
    }
}
