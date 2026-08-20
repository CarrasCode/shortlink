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
        ShortLink link = store.findByCode(code).orElseThrow(LinkNotFoundException::new);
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
