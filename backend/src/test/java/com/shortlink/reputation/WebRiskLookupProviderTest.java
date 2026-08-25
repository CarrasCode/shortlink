package com.shortlink.reputation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shortlink.reputation.application.ReputationLookupResult;
import com.shortlink.reputation.infrastructure.configuration.ReputationProperties;
import com.shortlink.reputation.infrastructure.provider.WebRiskLookupProvider;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class WebRiskLookupProviderTest {
    @Test
    void mapsRequestedThreatsAndEmptyResponseWithoutCallingWhenClosed() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        var provider = new WebRiskLookupProvider(builder, enabled());
        server.expect(requestTo("https://webrisk.googleapis.com/v1/uris:search?threatTypes=MALWARE&threatTypes=SOCIAL_ENGINEERING&threatTypes=UNWANTED_SOFTWARE&uri=https%3A%2F%2Fexample.test%2Flanding&key=backend-key"))
                .andRespond(withSuccess("{\"threat\":{\"threatTypes\":[\"SOCIAL_ENGINEERING\"]}}", org.springframework.http.MediaType.APPLICATION_JSON));
        assertThat(provider.lookup("https://example.test/landing").match()).isEqualTo(com.shortlink.reputation.domain.ReputationMatch.SOCIAL_ENGINEERING);
        server.verify();

        var closed = new WebRiskLookupProvider(RestClient.builder(), ReputationProperties.disabledDefaults());
        assertThat(closed.lookup("https://example.test/landing").match()).isNull();
    }

    @Test
    void rejectsUnsafeDestinationAndNeverExposesProviderFailure() {
        var provider = new WebRiskLookupProvider(RestClient.builder(), enabled());
        assertThatThrownBy(() -> provider.lookup("not a url")).hasMessage("reputation provider request failed");
    }

    private static ReputationProperties enabled() {
        return new ReputationProperties(true, true, false, true, true, true, true, true, Duration.ofHours(24),
                true, true, true, "https://webrisk.googleapis.com", "backend-key");
    }
}
