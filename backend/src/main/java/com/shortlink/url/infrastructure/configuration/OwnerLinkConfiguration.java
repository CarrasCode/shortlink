package com.shortlink.url.infrastructure.configuration;
import com.shortlink.url.application.OwnerLinkCursorCodec;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.beans.factory.annotation.Value;
@Configuration
public class OwnerLinkConfiguration {
    @Bean OwnerLinkCursorCodec ownerLinkCursorCodec(@Value("${url.cursor-secret:}") String secret) { if (secret == null || secret.isBlank()) throw new IllegalStateException("SHORTLINK_CURSOR_SECRET must be configured and non-blank"); return new OwnerLinkCursorCodec(secret); }
}
