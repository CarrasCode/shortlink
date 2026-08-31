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
    private final CreateLinkTransaction transaction;
    private final Clock clock;
    private final UrlProperties properties;

    @org.springframework.beans.factory.annotation.Autowired
    public CreateLinkService(DestinationValidator validator, CodeGenerator generator, CreateLinkTransaction transaction,
                             Clock clock, UrlProperties properties) {
        this.validator = validator;
        this.generator = generator;
        this.transaction = transaction;
        this.clock = clock;
        this.properties = properties;
    }

    public CreateLinkService(DestinationValidator validator, CodeGenerator generator, ShortLinkStore store,
                             Clock clock, UrlProperties properties) {
        this(validator, generator, new CreateLinkTransaction(store, (linkId, destination) -> { }), clock, properties);
    }

    public ShortLink create(String destination) {
        return create(destination, null, null);
    }

    public ShortLink create(String destination, UUID ownerId) {
        return create(destination, ownerId, null);
    }

    public ShortLink create(String destination, UUID ownerId, String requestedAlias) {
        return create(destination, ownerId, requestedAlias, null);
    }

    public ShortLink create(String destination, UUID ownerId, String requestedAlias,
                            ExpirationPolicy expirationPolicy) {
        String validDestination = validator.validate(destination);
        AliasPolicy.Alias alias = requestedAlias == null ? null : AliasPolicy.validateForCreation(requestedAlias);
        Instant now = clock.instant();
        Instant expiresAt = expirationPolicy == null
                ? now.plus(properties.lifetime())
                : expirationPolicy.expiresAt(now);
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            ShortLink link = new ShortLink(UUID.randomUUID(), generator.nextCode(), validDestination,
                    ShortLinkStatus.ACTIVE, now, expiresAt, ownerId, null, null,
                    alias == null ? null : alias.display(), alias == null ? null : alias.canonical());
            try {
                return transaction.persist(link);
            } catch (CodeCollision collision) {
                if (attempt == MAX_ATTEMPTS) {
                    throw new CodeCollisionExhaustedException();
                }
            }
        }
        throw new AssertionError("unreachable collision attempt");
    }
}
