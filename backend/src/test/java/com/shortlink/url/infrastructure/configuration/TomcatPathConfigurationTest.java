package com.shortlink.url.infrastructure.configuration;

import static org.assertj.core.api.Assertions.assertThat;

import org.apache.catalina.connector.Connector;
import org.junit.jupiter.api.Test;
import org.springframework.boot.web.embedded.tomcat.TomcatServletWebServerFactory;

class TomcatPathConfigurationTest {
    @Test
    void passesEncodedSeparatorsThroughToApplicationRouting() {
        TomcatServletWebServerFactory factory = new TomcatServletWebServerFactory();
        new TomcatPathConfiguration().encodedPathCustomizer().customize(factory);
        Connector connector = new Connector();

        factory.getTomcatConnectorCustomizers().forEach(customizer -> customizer.customize(connector));

        assertThat(connector.getEncodedSolidusHandling()).isEqualTo("passthrough");
        assertThat(connector.getEncodedReverseSolidusHandling()).isEqualTo("passthrough");
    }
}
