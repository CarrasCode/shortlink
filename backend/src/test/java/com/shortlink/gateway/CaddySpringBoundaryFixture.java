package com.shortlink.gateway;

import com.shortlink.analytics.AnalyticsConfiguration;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.autoconfigure.web.servlet.DispatcherServletAutoConfiguration;
import org.springframework.boot.autoconfigure.web.servlet.ServletWebServerFactoryAutoConfiguration;
import org.springframework.boot.autoconfigure.web.servlet.WebMvcAutoConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

public final class CaddySpringBoundaryFixture {
    private CaddySpringBoundaryFixture() {
    }

    public static void main(String[] args) {
        SpringApplication.run(FixtureConfiguration.class,
                "--server.port=8080",
                "--analytics.country.trusted-caddy-peers=10.254.253.2",
                "--analytics.country.enabled=false",
                "--spring.main.banner-mode=off");
    }

    @SpringBootConfiguration(proxyBeanMethods = false)
    @Import({AnalyticsConfiguration.class, BoundaryController.class})
    @ImportAutoConfiguration({
            ServletWebServerFactoryAutoConfiguration.class,
            DispatcherServletAutoConfiguration.class,
            WebMvcAutoConfiguration.class
    })
    static class FixtureConfiguration {
    }

    @RestController
    static class BoundaryController {
        private static final String CLIENT_IP_HEADER = "X-ShortLink-Client-IP";

        private final TrustedCaddyClientIpResolver clientIpResolver;

        BoundaryController(TrustedCaddyClientIpResolver clientIpResolver) {
            this.clientIpResolver = clientIpResolver;
        }

        @GetMapping(value = "/boundary", produces = MediaType.TEXT_PLAIN_VALUE)
        String boundary(HttpServletRequest request) {
            String peer = request.getRemoteAddr();
            String header = request.getHeader(CLIENT_IP_HEADER);
            String resolved = clientIpResolver.resolve(peer, header).orElse("<absent>");
            return "peer=" + peer
                    + "\nheader=" + (header == null ? "<absent>" : header)
                    + "\nresolved=" + resolved;
        }
    }
}
