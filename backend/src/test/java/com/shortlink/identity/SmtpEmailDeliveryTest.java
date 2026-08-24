package com.shortlink.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.shortlink.identity.application.EmailDelivery;
import com.shortlink.identity.infrastructure.LoggingEmailDelivery;
import com.shortlink.identity.infrastructure.SmtpEmailDelivery;
import jakarta.mail.BodyPart;
import jakarta.mail.Message;
import jakarta.mail.Session;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Path;
import java.util.Properties;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.autoconfigure.mail.MailProperties;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.mail.javamail.JavaMailSender;

class SmtpEmailDeliveryTest {
    private static final String PUBLIC_ORIGIN = "https://short.example";

    @Test
    void sendsBrandedSpanishVerificationWithManualTokenFlow() throws Exception {
        JavaMailSender sender = mock(JavaMailSender.class);
        when(sender.createMimeMessage()).thenReturn(new MimeMessage(Session.getInstance(new Properties())));
        SmtpEmailDelivery delivery = delivery(sender, "no-reply@example.com");

        delivery.sendVerification("owner@example.com", "verify-token");

        SentEmail sent = sentEmail(sender);
        InternetAddress from = (InternetAddress) sent.message().getFrom()[0];
        assertThat(from.getAddress()).isEqualTo("no-reply@example.com");
        assertThat(from.getPersonal()).isEqualTo("curtu.");
        assertThat(sent.message().getRecipients(Message.RecipientType.TO))
                .extracting(address -> ((InternetAddress) address).getAddress())
                .containsExactly("owner@example.com");
        assertThat(sent.message().getSubject()).isEqualTo("Verifica tu cuenta en curtu.");
        assertThat(sent.plain()).contains("Verifica tu cuenta", "Código de verificación", "verify-token",
                PUBLIC_ORIGIN + "/app/verify", "vence en 24 horas", "No compartas el código");
        assertThat(sent.html()).contains("curtu.", "Verifica tu cuenta", "verify-token",
                        "href=\"" + PUBLIC_ORIGIN + "/app/verify\"", "vence en 24 horas")
                .doesNotContain("?token=", "token=verify-token");
        assertInlineLogo(sent.logo());
    }

    @Test
    void sendsBrandedSpanishResetWithManualTokenFlow() throws Exception {
        JavaMailSender sender = mock(JavaMailSender.class);
        when(sender.createMimeMessage()).thenReturn(new MimeMessage(Session.getInstance(new Properties())));
        SmtpEmailDelivery delivery = delivery(sender, "no-reply@example.com");

        delivery.sendReset("owner@example.com", "reset-token");

        SentEmail sent = sentEmail(sender);
        assertThat(sent.message().getSubject()).isEqualTo("Restablece tu contraseña de curtu.");
        assertThat(sent.plain()).contains("Restablece tu contraseña", "Código de recuperación", "reset-token",
                PUBLIC_ORIGIN + "/app/reset", "vence en 30 minutos", "Tu contraseña seguirá siendo la misma");
        assertThat(sent.html()).contains("curtu.", "Restablece tu contrase&ntilde;a", "reset-token",
                        "href=\"" + PUBLIC_ORIGIN + "/app/reset\"", "vence en 30 minutos")
                .doesNotContain("?token=", "token=reset-token");
        assertInlineLogo(sent.logo());
    }

    @Test
    void escapesTokenBeforeRenderingHtml() throws Exception {
        JavaMailSender sender = mock(JavaMailSender.class);
        when(sender.createMimeMessage()).thenReturn(new MimeMessage(Session.getInstance(new Properties())));

        delivery(sender, "no-reply@example.com").sendVerification("owner@example.com", "<token&\"");

        SentEmail sent = sentEmail(sender);
        assertThat(sent.plain()).contains("<token&\"");
        assertThat(sent.html()).contains("&lt;token&amp;&quot;").doesNotContain("<token&\"");
    }

    @Test
    void rejectsMissingSenderInSmtpMode() {
        assertThatThrownBy(() -> delivery(mock(JavaMailSender.class), " "))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("identity.email.from must be a valid email address");
    }

    @ParameterizedTest
    @ValueSource(strings = {"host", "username", "password"})
    void rejectsMissingRequiredSmtpConfiguration(String property) {
        MailProperties mail = configuredMail();
        switch (property) {
            case "host" -> mail.setHost("");
            case "username" -> mail.setUsername("");
            case "password" -> mail.setPassword("");
            default -> throw new IllegalArgumentException(property);
        }

        assertThatThrownBy(() -> new SmtpEmailDelivery(
                mock(JavaMailSender.class), mail, "no-reply@example.com", PUBLIC_ORIGIN))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("spring.mail." + property + " is required when identity.email.mode=smtp");
    }

    @Test
    void defaultLogModeStartsWithoutSmtpConfiguration() {
        new ApplicationContextRunner()
                .withUserConfiguration(LoggingEmailDelivery.class, SmtpEmailDelivery.class)
                .run(context -> {
                    assertThat(context.getStartupFailure()).isNull();
                    assertThat(context.getBean(EmailDelivery.class)).isInstanceOf(LoggingEmailDelivery.class);
                });
    }

    @Test
    void declaresSesCompatibleSmtpEnvironmentContracts() throws IOException {
        Path backendProjectDirectory = Path.of("").toAbsolutePath().normalize();
        Path applicationYaml = backendProjectDirectory.resolve("src/main/resources/application.yml");
        FileSystemResource resource = new FileSystemResource(applicationYaml);

        assertThat(backendProjectDirectory.resolve("pom.xml")).isRegularFile();
        assertThat(resource.getFile().toPath().toAbsolutePath().normalize()).isEqualTo(applicationYaml);
        assertThat(applicationYaml).isRegularFile();

        PropertySource<?> properties = new YamlPropertySourceLoader()
                .load("application.yml", resource)
                .getFirst();

        assertThat(properties.getProperty("spring.mail.host")).isEqualTo("${SPRING_MAIL_HOST:}");
        assertThat(properties.getProperty("spring.mail.port")).isEqualTo("${SPRING_MAIL_PORT:587}");
        assertThat(properties.getProperty("spring.mail.username")).isEqualTo("${SPRING_MAIL_USERNAME:}");
        assertThat(properties.getProperty("spring.mail.password")).isEqualTo("${SPRING_MAIL_PASSWORD:}");
        assertThat(properties.getProperty("spring.mail.properties.mail.smtp.auth"))
                .isEqualTo("${SPRING_MAIL_SMTP_AUTH:true}");
        assertThat(properties.getProperty("spring.mail.properties.mail.smtp.starttls.enable"))
                .isEqualTo("${SPRING_MAIL_SMTP_STARTTLS_ENABLE:true}");
        assertThat(properties.getProperty("spring.mail.properties.mail.smtp.starttls.required"))
                .isEqualTo("${SPRING_MAIL_SMTP_STARTTLS_REQUIRED:true}");
    }

    private static SmtpEmailDelivery delivery(JavaMailSender sender, String from) {
        return new SmtpEmailDelivery(sender, configuredMail(), from, PUBLIC_ORIGIN);
    }

    private static MailProperties configuredMail() {
        MailProperties mail = new MailProperties();
        mail.setHost("email-smtp.example.amazonaws.com");
        mail.setUsername("smtp-user");
        mail.setPassword("smtp-password");
        return mail;
    }

    private static SentEmail sentEmail(JavaMailSender sender) throws Exception {
        ArgumentCaptor<MimeMessage> message = ArgumentCaptor.forClass(MimeMessage.class);
        verify(sender).send(message.capture());
        MimeMessage captured = message.getValue();
        captured.saveChanges();
        ByteArrayOutputStream wire = new ByteArrayOutputStream();
        captured.writeTo(wire);
        MimeMessage value = new MimeMessage(
                Session.getInstance(new Properties()), new ByteArrayInputStream(wire.toByteArray()));
        MimeMultipart related = (MimeMultipart) value.getContent();
        assertThat(related.getContentType()).startsWith("multipart/related");
        MimeMultipart alternatives = (MimeMultipart) related.getBodyPart(0).getContent();
        assertThat(alternatives.getContentType()).startsWith("multipart/alternative");
        assertThat(alternatives.getCount()).isEqualTo(2);
        assertThat(alternatives.getBodyPart(0).getContentType()).startsWith("text/plain");
        assertThat(alternatives.getBodyPart(1).getContentType()).startsWith("text/html");
        return new SentEmail(value, (String) alternatives.getBodyPart(0).getContent(),
                (String) alternatives.getBodyPart(1).getContent(), related.getBodyPart(1));
    }

    private static void assertInlineLogo(BodyPart logo) throws Exception {
        assertThat(logo.getHeader("Content-ID")).containsExactly("<curtu-logo>");
        assertThat(logo.getDisposition()).isEqualTo("inline");
        assertThat(logo.getContentType()).startsWith("image/png");
        byte[] bytes = logo.getInputStream().readAllBytes();
        assertThat(bytes).isNotEmpty();
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(bytes));
        assertThat(image).isNotNull();
        assertThat(image.getWidth()).isEqualTo(128);
        assertThat(image.getHeight()).isEqualTo(128);
    }

    private record SentEmail(MimeMessage message, String plain, String html, BodyPart logo) { }
}
