package com.shortlink;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.Map;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.flywaydb.core.Flyway;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(com.shortlink.identity.JwtTestConfiguration.class)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class BackendFoundationTest {

    private static final DockerImageName POSTGRES_IMAGE = DockerImageName
            .parse(System.getProperty("shortlink.testcontainers.image", "postgres:16-alpine"))
            .asCompatibleSubstituteFor("postgres");

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)
            .withDatabaseName("shortlink")
            .withUsername("shortlink")
            .withPassword("shortlink")
            .withStartupTimeout(Duration.ofMinutes(2));

    @DynamicPropertySource
    static void databaseProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @LocalServerPort
    int port;

    @Autowired
    JdbcTemplate jdbcTemplate;

    @Autowired
    Flyway flyway;

    @Autowired
    TestRestTemplate restTemplate;

    @AfterAll
    static void stopContainer() {
        if (postgres.isRunning()) {
            postgres.stop();
        }
    }

    @Test
    @Order(1)
    void startsWithConnectivityMigrationAndDatabaseReadiness() {
        assertThat(jdbcTemplate.queryForObject("SELECT 1", Integer.class)).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE version = '1' AND success = true",
                Integer.class)).isEqualTo(1);

        assertHealth("/actuator/health", HttpStatus.OK, "UP");
        assertHealth("/actuator/health/readiness", HttpStatus.OK, "UP");
    }

    @Test
    @Order(2)
    void rerunningFlywayIsIdempotent() {
        flyway.migrate();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE version = '1'",
                Integer.class)).isEqualTo(1);
    }

    @Test
    @Order(3)
    void databaseLossIsVisibleThroughHealthAndReadiness() {
        postgres.stop();

        awaitUnhealthy("/actuator/health");
        ResponseEntity<Map<String, Object>> readiness = restTemplate.exchange(
                url("/actuator/health/readiness"),
                org.springframework.http.HttpMethod.GET,
                null,
                new ParameterizedTypeReference<>() {
                });
        assertThat(readiness.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(readiness.getBody()).containsEntry("status", "DOWN");
    }

    private void assertHealth(String path, HttpStatus status, String expectedStatus) {
        ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                url(path),
                org.springframework.http.HttpMethod.GET,
                null,
                new ParameterizedTypeReference<>() {
                });
        assertThat(response.getStatusCode()).isEqualTo(status);
        assertThat(response.getBody()).containsEntry("status", expectedStatus);
    }

    private void awaitUnhealthy(String path) {
        AssertionError lastFailure = null;
        for (int attempt = 0; attempt < 15; attempt++) {
            try {
                assertHealth(path, HttpStatus.SERVICE_UNAVAILABLE, "DOWN");
                return;
            } catch (AssertionError failure) {
                lastFailure = failure;
                try {
                    Thread.sleep(1_000);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    throw new AssertionError("Interrupted while waiting for database health to fail", interrupted);
                }
            }
        }
        throw lastFailure;
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }
}
