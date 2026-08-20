package com.shortlink.identity.infrastructure;

import com.shortlink.caller.CallerContext;
import java.util.Optional;
import java.util.UUID;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

@Component
public class SpringCallerContext implements CallerContext {
    private final IdentityRepository repository;

    public SpringCallerContext(IdentityRepository repository) {
        this.repository = repository;
    }

    @Override
    public Optional<UUID> callerId() {
        Object principal = SecurityContextHolder.getContext().getAuthentication() == null
                ? null : SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return principal instanceof UUID id ? Optional.of(id) : Optional.empty();
    }

    @Override
    public boolean verified() {
        return callerId().map(repository::verified).orElse(false);
    }
}
