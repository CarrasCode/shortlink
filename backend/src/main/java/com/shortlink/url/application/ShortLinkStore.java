package com.shortlink.url.application;

import com.shortlink.url.domain.ShortLink;
import java.util.Optional;

public interface ShortLinkStore {
    ShortLink insert(ShortLink link);
    Optional<ShortLink> findByCode(String code);
    Optional<ShortLink> findByAliasCanonical(String canonicalAlias);
}
