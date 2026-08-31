package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.shortlink.url.application.Base62CodeGenerator;
import com.shortlink.url.application.CodeCollision;
import com.shortlink.url.application.CodeCollisionExhaustedException;
import com.shortlink.url.application.CreateLinkService;
import com.shortlink.url.application.DestinationValidator;
import com.shortlink.url.application.ExpirationPolicy;
import com.shortlink.url.application.ShortLinkStore;
import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.infrastructure.configuration.UrlProperties;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import java.security.SecureRandom;

class CreateLinkServiceTest {
    private final Clock clock = Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);

    @Test
    void retriesFourCollisionsAndCreatesOnFifthAttempt() {
        ShortLinkStore store = mock(ShortLinkStore.class);
        when(store.insert(org.mockito.ArgumentMatchers.any(ShortLink.class)))
                .thenThrow(new CodeCollision()).thenThrow(new CodeCollision())
                .thenThrow(new CodeCollision()).thenThrow(new CodeCollision())
                .thenAnswer(invocation -> invocation.getArgument(0));
        CreateLinkService service = service(store, () -> "Ab12cd34");

        ShortLink result = service.create("https://example.com");

        assertThat(result.code()).isEqualTo("Ab12cd34");
        org.mockito.Mockito.verify(store, org.mockito.Mockito.times(5)).insert(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void stopsAtExactlyFiveCollisions() {
        ShortLinkStore store = mock(ShortLinkStore.class);
        when(store.insert(org.mockito.ArgumentMatchers.any())).thenThrow(new CodeCollision());
        CreateLinkService service = service(store, () -> "Ab12cd34");

        assertThatThrownBy(() -> service.create("https://example.com"))
                .isInstanceOf(CodeCollisionExhaustedException.class);
        org.mockito.Mockito.verify(store, org.mockito.Mockito.times(5)).insert(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void realGeneratorProducesEightCharacterBase62Codes() {
        Base62CodeGenerator generator = new Base62CodeGenerator(new SecureRandom());

        assertThat(generator.nextCode()).matches("[A-Za-z0-9]{8}");
    }

    @Test
    void propagatesNullableOwnerWithoutChangingIndependentCreation() {
        ShortLinkStore store = mock(ShortLinkStore.class);
        when(store.insert(org.mockito.ArgumentMatchers.any(ShortLink.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        CreateLinkService service = service(store, () -> "Ab12cd34");
        UUID owner = UUID.randomUUID();

        ShortLink anonymous = service.create("https://example.com/anonymous", null);
        ShortLink owned = service.create("https://example.com/owned", owner);

        assertThat(anonymous.ownerId()).isNull();
        assertThat(owned.ownerId()).isEqualTo(owner);
        assertThat(anonymous.expiresAt()).isEqualTo(clock.instant().plus(Duration.ofDays(30)));
        assertThat(owned.expiresAt()).isEqualTo(clock.instant().plus(Duration.ofDays(30)));
    }

    @ParameterizedTest
    @EnumSource(value = ExpirationPolicy.class, names = "NEVER", mode = EnumSource.Mode.EXCLUDE)
    void appliesEveryAllowedFiniteExpirationPolicy(ExpirationPolicy policy) {
        ShortLinkStore store = mock(ShortLinkStore.class);
        when(store.insert(org.mockito.ArgumentMatchers.any(ShortLink.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        ShortLink link = service(store, () -> "Ab12cd34")
                .create("https://example.com", UUID.randomUUID(), null, policy);

        assertThat(link.expiresAt()).isEqualTo(policy.expiresAt(clock.instant()));
    }

    @Test
    void createsPermanentLinkWithoutExpiry() {
        ShortLinkStore store = mock(ShortLinkStore.class);
        when(store.insert(org.mockito.ArgumentMatchers.any(ShortLink.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        ShortLink link = service(store, () -> "Ab12cd34")
                .create("https://example.com", UUID.randomUUID(), null, ExpirationPolicy.NEVER);

        assertThat(link.expiresAt()).isNull();
    }

    @Test
    void preservesAliasDisplayAndBuildsLowercaseCanonicalIdentityWithoutTrimming() {
        ShortLinkStore store = mock(ShortLinkStore.class);
        when(store.insert(org.mockito.ArgumentMatchers.any(ShortLink.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        CreateLinkService service = service(store, () -> "Ab12cd34");

        ShortLink link = service.create("https://example.com/owned", UUID.randomUUID(), "My-Story");

        assertThat(link.aliasDisplay()).isEqualTo("My-Story");
        assertThat(link.aliasCanonical()).isEqualTo("my-story");
        assertThatThrownBy(() -> service.create("https://example.com", UUID.randomUUID(), " My-Story"))
                .isInstanceOf(com.shortlink.url.application.AliasInvalidFormatException.class);
    }

    private CreateLinkService service(ShortLinkStore store, com.shortlink.url.application.CodeGenerator generator) {
        return new CreateLinkService(new DestinationValidator(), generator, store, clock,
                new UrlProperties(Duration.ofDays(30), "https://shortlink.local"));
    }
}
