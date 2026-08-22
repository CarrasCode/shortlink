package com.shortlink.identity;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Autowired;

@Service
public class JwtTokenService {
    private final JwtProperties properties;
    private final Clock clock;
    private final KeyPair keys;

    @Autowired
    public JwtTokenService(JwtProperties properties, Clock clock, KeyPair keys) {
        this.properties = properties;
        this.clock = clock;
        this.keys = keys;
    }

    public Issued issue(String userId, String sessionId, long version) {
        Instant now = clock.instant();
        return new Issued(token(userId, sessionId, version, "access", now, properties.accessTtl()),
                token(userId, sessionId, version, "refresh", now, properties.refreshTtl()));
    }

    public SignedJWT parseAndVerify(String serialized) {
        try {
            SignedJWT jwt = SignedJWT.parse(serialized);
            if (!JWSAlgorithm.RS256.equals(jwt.getHeader().getAlgorithm()) ||
                    !properties.keyId().equals(jwt.getHeader().getKeyID()) ||
                    !jwt.verify(new com.nimbusds.jose.crypto.RSASSAVerifier((RSAPublicKey) keys.getPublic()))) {
                throw new IllegalArgumentException("invalid token");
            }
            JWTClaimsSet claims = jwt.getJWTClaimsSet();
            Instant now = clock.instant();
            if (!properties.issuer().equals(claims.getIssuer()) || !claims.getAudience().contains(properties.audience()) ||
                    claims.getSubject() == null || claims.getClaim("sid") == null || claims.getClaim("ver") == null ||
                    claims.getIssueTime() == null || claims.getExpirationTime() == null ||
                    !claims.getExpirationTime().toInstant().isAfter(now)) throw new IllegalArgumentException("invalid claims");
            return jwt;
        } catch (Exception e) {
            throw new IllegalArgumentException("invalid token", e);
        }
    }

    public static JwtTokenService testInstance(Clock clock) {
        JwtProperties p = new JwtProperties("https://shortlink.local", "shortlink-api", Duration.ofMinutes(15), Duration.ofDays(7), false, "test", null, null);
        try { var g=KeyPairGenerator.getInstance("RSA"); g.initialize(2048); return new JwtTokenService(p, clock, g.generateKeyPair()); }
        catch (Exception e) { throw new IllegalStateException(e); }
    }

    private SignedJWT token(String user, String session, long version, String type, Instant now, Duration ttl) {
        JWTClaimsSet claims = new JWTClaimsSet.Builder().issuer(properties.issuer()).audience(List.of(properties.audience()))
                .subject(user).claim("sid", session).claim("ver", version).claim("typ", type)
                .issueTime(Date.from(now)).expirationTime(Date.from(now.plus(ttl))).build();
        SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(properties.keyId()).type(com.nimbusds.jose.JOSEObjectType.JWT).build(), claims);
        try { jwt.sign(new RSASSASigner(keys.getPrivate())); return jwt; } catch (JOSEException e) { throw new IllegalStateException(e); }
    }

    public record Issued(SignedJWT access, SignedJWT refresh) { }
}
