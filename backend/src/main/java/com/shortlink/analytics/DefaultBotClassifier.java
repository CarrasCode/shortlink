package com.shortlink.analytics;

import java.util.Locale;
import java.util.Set;
import org.springframework.stereotype.Component;

@Component
public class DefaultBotClassifier implements BotClassifier {
    private static final Set<String> TOKENS = Set.of("bot", "crawler", "spider", "slurp", "headless");

    @Override
    public String classify(String userAgent) {
        if (userAgent == null || userAgent.indexOf('\u0000') >= 0) return AnalyticsObservation.NOT_IDENTIFIED_AS_BOT;
        String value = userAgent.toLowerCase(Locale.ROOT);
        return TOKENS.stream().anyMatch(value::contains)
                ? AnalyticsObservation.BOT_IDENTIFIED : AnalyticsObservation.NOT_IDENTIFIED_AS_BOT;
    }
}
