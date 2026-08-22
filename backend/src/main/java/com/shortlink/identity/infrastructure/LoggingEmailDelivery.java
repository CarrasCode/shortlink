package com.shortlink.identity.infrastructure;

import com.shortlink.identity.application.EmailDelivery;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name="identity.email.mode", havingValue="log", matchIfMissing=true)
public class LoggingEmailDelivery implements EmailDelivery {
    private static final Logger LOG = LoggerFactory.getLogger(LoggingEmailDelivery.class);
    public void sendVerification(String email, String token) { LOG.info("Verification email queued for {} token={}", email, token); }
    public void sendReset(String email, String token) { LOG.info("Password reset email queued for {} token={}", email, token); }
}
