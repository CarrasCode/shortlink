package com.shortlink.analytics;

import com.shortlink.url.domain.ShortLink;

public interface AnalyticsObserver {
    void offer(ShortLink link, String peerAddress, String userAgent, String clientIp);
}
