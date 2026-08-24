package com.shortlink.identity.infrastructure;

import com.shortlink.identity.IdentityRules;
import com.shortlink.identity.application.EmailDelivery;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.io.UnsupportedEncodingException;
import java.nio.charset.StandardCharsets;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.mail.MailProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mail.MailPreparationException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

@Component
@ConditionalOnProperty(name="identity.email.mode", havingValue="smtp")
public class SmtpEmailDelivery implements EmailDelivery {
    private static final String BRAND_NAME = "curtu.";
    private static final String LOGO_CID = "curtu-logo";
    private static final ClassPathResource LOGO = new ClassPathResource("curtu-logo.png");
    private final JavaMailSender sender;
    private final String from;
    private final String publicOrigin;

    public SmtpEmailDelivery(JavaMailSender sender, MailProperties mail,
                             @Value("${identity.email.from:}") String from,
                             @Value("${url.public-origin}") String publicOrigin) {
        this.sender = sender;
        require("spring.mail.host", mail.getHost());
        require("spring.mail.username", mail.getUsername());
        require("spring.mail.password", mail.getPassword());
        try {
            this.from = IdentityRules.email(from);
        } catch (IllegalArgumentException invalid) {
            throw new IllegalStateException(
                    "identity.email.from must be a valid email address when identity.email.mode=smtp", invalid);
        }
        this.publicOrigin = publicOrigin.endsWith("/")
                ? publicOrigin.substring(0, publicOrigin.length() - 1)
                : publicOrigin;
    }

    public void sendVerification(String email, String token) {
        send(email, token, "Verifica tu cuenta en curtu.", "Verificación de cuenta",
                "Verifica tu cuenta",
                "Usa este código para confirmar tu dirección de correo y activar tu cuenta.",
                "Código de verificación", publicOrigin + "/app/verify",
                "Este código vence en 24 horas.",
                "Si no creaste esta cuenta, ignora este mensaje. No compartas el código con nadie.");
    }

    public void sendReset(String email, String token) {
        send(email, token, "Restablece tu contraseña de curtu.", "Recuperación de contraseña",
                "Restablece tu contraseña",
                "Usa este código para elegir una nueva contraseña y recuperar el acceso a tu cuenta.",
                "Código de recuperación", publicOrigin + "/app/reset",
                "Este código vence en 30 minutos.",
                "Si no solicitaste este cambio, ignora el mensaje. Tu contraseña seguirá siendo la misma. No compartas el código con nadie.");
    }

    private void send(String to, String token, String subject, String preheader, String title,
                      String introduction, String tokenLabel, String route, String expiry, String security) {
        MimeMessage message = sender.createMimeMessage();
        try {
            MimeMessageHelper helper = new MimeMessageHelper(
                    message, MimeMessageHelper.MULTIPART_MODE_RELATED, StandardCharsets.UTF_8.name());
            helper.setFrom(from, BRAND_NAME);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(plainText(title, introduction, tokenLabel, token, route, expiry, security),
                    html(preheader, title, introduction, tokenLabel, token, route, expiry, security));
            helper.addInline(LOGO_CID, LOGO, "image/png");
            sender.send(message);
        } catch (MessagingException | UnsupportedEncodingException exception) {
            throw new MailPreparationException("Could not prepare transactional email", exception);
        }
    }

    private static String plainText(String title, String introduction, String tokenLabel, String token,
                                    String route, String expiry, String security) {
        return """
                curtu.

                %s

                %s

                %s:
                %s

                Abre %s e introduce el código manualmente.

                %s
                %s
                """.formatted(title, introduction, tokenLabel, token, route, expiry, security);
    }

    private static String html(String preheader, String title, String introduction, String tokenLabel,
                               String token, String route, String expiry, String security) {
        return """
                <!doctype html>
                <html lang="es">
                <body style="margin:0;padding:0;background:#fff8ed;color:#201f1a;font-family:Arial,Helvetica,sans-serif;">
                  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">%s</div>
                  <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="background:#fff8ed;">
                    <tr><td align="center" style="padding:32px 16px;">
                      <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:2px solid #201f1a;">
                        <tr><td style="padding:24px 28px;background:#201f1a;color:#fff8ed;">
                          <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
                            <td style="padding-right:12px;"><img src="cid:curtu-logo" width="48" height="48" alt="Logotipo de curtu." style="display:block;border:0;width:48px;height:48px;"></td>
                            <td style="font-size:30px;line-height:34px;font-weight:700;letter-spacing:-1px;">curtu.</td>
                          </tr></table>
                        </td></tr>
                        <tr><td style="padding:32px 28px 12px;">
                          <p style="margin:0 0 10px;color:#6547df;font-size:13px;line-height:18px;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Acceso seguro</p>
                          <h1 style="margin:0 0 16px;font-size:30px;line-height:36px;color:#201f1a;">%s</h1>
                          <p style="margin:0;font-size:16px;line-height:25px;color:#3f3d35;">%s</p>
                        </td></tr>
                        <tr><td style="padding:20px 28px;">
                          <p style="margin:0 0 8px;font-size:13px;line-height:18px;font-weight:700;color:#3f3d35;">%s</p>
                          <div style="padding:18px 16px;background:#efffb8;border:2px solid #201f1a;font-family:'Courier New',Courier,monospace;font-size:24px;line-height:32px;font-weight:700;letter-spacing:2px;text-align:center;word-break:break-all;">%s</div>
                        </td></tr>
                        <tr><td align="center" style="padding:4px 28px 24px;">
                          <a href="%s" style="display:inline-block;padding:14px 24px;background:#d6ff4b;border:2px solid #201f1a;color:#201f1a;font-size:16px;line-height:20px;font-weight:700;text-decoration:none;">Abrir curtu.</a>
                          <p style="margin:14px 0 0;font-size:13px;line-height:20px;color:#5a574e;">Introduce el código manualmente. El enlace no contiene tu código.</p>
                        </td></tr>
                        <tr><td style="padding:20px 28px;background:#f2ecff;border-top:2px solid #201f1a;">
                          <p style="margin:0 0 8px;font-size:14px;line-height:21px;font-weight:700;color:#201f1a;">%s</p>
                          <p style="margin:0;font-size:13px;line-height:20px;color:#3f3d35;">%s</p>
                        </td></tr>
                      </table>
                    </td></tr>
                  </table>
                </body>
                </html>
                """.formatted(h(preheader), h(title), h(introduction), h(tokenLabel), h(token), h(route),
                h(expiry), h(security));
    }

    private static String h(String value) {
        return HtmlUtils.htmlEscape(value);
    }

    private static void require(String property, String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalStateException(property + " is required when identity.email.mode=smtp");
        }
    }
}
