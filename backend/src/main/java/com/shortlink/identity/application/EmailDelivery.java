package com.shortlink.identity.application;

public interface EmailDelivery {
    void sendVerification(String email, String token);
    void sendReset(String email, String token);
}
