package com.shortlink.url.application;

import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.domain.ShortLinkStatus;
import com.shortlink.url.infrastructure.configuration.UrlProperties;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class CreateLinkService {
    public static final int MAX_ATTEMPTS = 5;
    private final DestinationValidator validator;
    private final CodeGenerator generator;
    private final ShortLinkStore store;
    private final Clock clock;
    private final UrlProperties properties;

    public CreateLinkService(DestinationValidator validator, CodeGenerator generator, ShortLinkStore store,
                             Clock clock, UrlProperties properties) {
        this.validator = validator;
        this.generator = generator;
        this.store = store;
        this.clock = clock;
        this.properties = properties;
    }

    public ShortLink create(String destination) {
        return create(destination, null);
    }

    public ShortLink create(String destination, UUID ownerId) {
        String validDestination = validator.validate(destination);
        Instant now = clock.instant();
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            ShortLink link = new ShortLink(UUID.randomUUID(), generator.nextCode(), validDestination,
                    ShortLinkStatus.ACTIVE, now, now.plus(properties.lifetime()), ownerId);
            try {
                return store.insert(link);
            } catch (CodeCollision collision) {
                if (attempt == MAX_ATTEMPTS) {
                    throw new CodeCollisionExhaustedException();
                }
            }
        }
        throw new AssertionError("unreachable collision attempt");
    }
}
