package com.shortlink.url.application;

import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.domain.ShortLinkStatus;
import java.time.Clock;
import org.springframework.stereotype.Service;

@Service
public class ResolveLinkService {
    private final ShortLinkStore store;
    private final Clock clock;

    public ResolveLinkService(ShortLinkStore store, Clock clock) {
        this.store = store;
        this.clock = clock;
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
        return link;
    }
}
