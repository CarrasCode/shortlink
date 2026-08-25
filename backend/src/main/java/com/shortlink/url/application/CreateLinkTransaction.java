package com.shortlink.url.application;

import com.shortlink.reputation.application.ReviewJobEnqueuer;
import com.shortlink.url.domain.ShortLink;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CreateLinkTransaction {
    private final ShortLinkStore store;
    private final ReviewJobEnqueuer enqueuer;

    public CreateLinkTransaction(ShortLinkStore store, ReviewJobEnqueuer enqueuer) {
        this.store = store;
        this.enqueuer = enqueuer;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public ShortLink persist(ShortLink link) {
        ShortLink persisted = store.insert(link);
        enqueuer.enqueueInitial(persisted.id(), persisted.destination());
        return persisted;
    }
}
