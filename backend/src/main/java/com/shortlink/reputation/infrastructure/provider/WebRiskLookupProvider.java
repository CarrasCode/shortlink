package com.shortlink.reputation.infrastructure.provider;

import com.fasterxml.jackson.databind.JsonNode;
import com.shortlink.reputation.application.ReputationLookupResult;
import com.shortlink.reputation.application.ReputationProvider;
import com.shortlink.reputation.domain.ReputationMatch;
import com.shortlink.reputation.infrastructure.configuration.ReputationProperties;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public final class WebRiskLookupProvider implements ReputationProvider {
    private static final String ENDPOINT = "https://webrisk.googleapis.com";
    private static final String FAILURE = "reputation provider request failed";
    private final RestClient client;
    private final ReputationProperties properties;

    public WebRiskLookupProvider(RestClient.Builder builder, ReputationProperties properties) {
        this.client = builder.baseUrl(ENDPOINT).build();
        this.properties = properties;
    }

    @Override
    public ReputationLookupResult lookup(String destination) {
        if (!properties.providerCallsAllowed()) return new ReputationLookupResult(null);
        try {
            URI.create(destination);
            String encodedDestination = encode(destination);
            String encodedKey = encode(properties.backendKey());
            URI requestUri = URI.create(ENDPOINT + "/v1/uris:search?threatTypes=MALWARE"
                    + "&threatTypes=SOCIAL_ENGINEERING&threatTypes=UNWANTED_SOFTWARE&uri="
                    + encodedDestination + "&key=" + encodedKey);
            JsonNode body = client.get().uri(requestUri)
                    .retrieve().body(JsonNode.class);
            JsonNode threats = body == null ? null : body.path("threat").path("threatTypes");
            if (threats != null && threats.isArray()) {
                for (JsonNode threat : threats) {
                    try { return new ReputationLookupResult(ReputationMatch.valueOf(threat.asText())); }
                    catch (IllegalArgumentException ignored) { }
                }
            }
            return new ReputationLookupResult(null);
        } catch (RuntimeException failure) {
            throw new IllegalStateException(FAILURE);
        }
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
