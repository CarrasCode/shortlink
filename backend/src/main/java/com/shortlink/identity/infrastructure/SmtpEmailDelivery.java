package com.shortlink.identity.infrastructure;

import com.shortlink.identity.application.EmailDelivery;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name="identity.email.mode", havingValue="smtp")
public class SmtpEmailDelivery implements EmailDelivery {
    private final JavaMailSender sender;
    public SmtpEmailDelivery(JavaMailSender sender) { this.sender=sender; }
    public void sendVerification(String email,String token) { send(email,"Verify your ShortLink account",token); }
    public void sendReset(String email,String token) { send(email,"Reset your ShortLink password",token); }
    private void send(String to,String subject,String token) { SimpleMailMessage message=new SimpleMailMessage(); message.setTo(to); message.setSubject(subject); message.setText(token); sender.send(message); }
}
