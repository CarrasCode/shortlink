package com.shortlink.url.infrastructure.http;

import com.shortlink.url.application.CreateLinkService;
import com.shortlink.url.application.ResolveLinkService;
import com.shortlink.caller.CallerContext;
import com.shortlink.url.domain.ShortLink;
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

    @Autowired
    public UrlController(CreateLinkService creator, ResolveLinkService resolver, CallerContext caller) {
        this.creator = creator;
        this.resolver = resolver;
        this.caller = caller;
    }

    public UrlController(CreateLinkService creator, ResolveLinkService resolver) {
        this(creator, resolver, () -> java.util.Optional.empty());
    }

    @PostMapping("/api/v1/links")
    public ResponseEntity<CreateLinkResponse> create(@RequestBody CreateLinkRequest request) {
        ShortLink link = creator.create(request.destination(), caller.callerId().orElse(null));
        return ResponseEntity.status(201).body(new CreateLinkResponse(link.code(), link.expiresAt()));
    }

    @GetMapping("/{code}")
    public ResponseEntity<Void> redirect(@PathVariable String code) {
        ShortLink link = resolver.resolve(code);
        return ResponseEntity.status(302).location(java.net.URI.create(link.destination())).build();
    }
}
