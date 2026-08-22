package com.shortlink.identity.infrastructure;

import org.springframework.context.annotation.Configuration;
import com.shortlink.identity.JwtProperties;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
public class IdentityConfiguration {
    @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }
    @Bean @ConditionalOnMissingBean(KeyPair.class) KeyPair jwtKeyPair(JwtProperties p) {
        if (p.privateKey()==null || p.publicKey()==null || p.privateKey().isBlank() || p.publicKey().isBlank() ||
                p.keyId()==null || p.keyId().isBlank() || p.issuer()==null || p.issuer().isBlank() || p.audience()==null || p.audience().isBlank())
            throw new IllegalStateException("identity JWT issuer, audience, active kid, private-key and public-key are required");
        try { var f=KeyFactory.getInstance("RSA"); return new KeyPair(f.generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(p.publicKey()))),
                f.generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(p.privateKey())))); }
        catch (Exception e) { throw new IllegalStateException("identity JWT keys must be base64 PKCS#8/X.509 RSA keys",e); }
    }
}
