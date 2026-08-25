package com.shortlink.url.application;

import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.domain.ShortLinkStatus;
import com.shortlink.reputation.application.ReputationReviewStore;
import com.shortlink.reputation.domain.ReputationStatus;
import com.shortlink.reputation.infrastructure.configuration.ReputationProperties;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class ResolveLinkService {
    private final ShortLinkStore store;
    private final Clock clock;
    private final ReputationReviewStore reputation;
    private final ReputationProperties reputationProperties;

    public ResolveLinkService(ShortLinkStore store, Clock clock) {
        this(store, clock, null, ReputationProperties.disabledDefaults());
    }

    @Autowired
    public ResolveLinkService(ShortLinkStore store, Clock clock, ReputationReviewStore reputation,
                              ReputationProperties reputationProperties) {
        this.store = store; this.clock = clock; this.reputation = reputation; this.reputationProperties = reputationProperties;
    }

    public ShortLink resolve(String code) {
        return requireActive(store.findByCode(code).orElseThrow(LinkNotFoundException::new));
    }

    public ShortLink resolveAlias(String alias) {
        String canonical = AliasPolicy.canonicalForResolution(alias).orElseThrow(LinkNotFoundException::new);
        return requireActive(store.findByAliasCanonical(canonical).orElseThrow(LinkNotFoundException::new));
    }

    private ShortLink requireActive(ShortLink link) {
        ShortLinkStatus lifecycleStatus = link.lifecycleStatus(clock.instant());
        if (lifecycleStatus == ShortLinkStatus.DELETED) {
            throw new LinkNotFoundException();
        }
        if (lifecycleStatus == ShortLinkStatus.EXPIRED) {
            throw new LinkExpiredException();
        }
        if (reputationProperties.enforcementAllowed() && reputation != null
                && reputation.findByLinkId(link.id()).map(r -> r.status() == ReputationStatus.BLOCKED).orElse(false)) {
            throw new LinkNotFoundException();
        }
        return link;
    }
}
