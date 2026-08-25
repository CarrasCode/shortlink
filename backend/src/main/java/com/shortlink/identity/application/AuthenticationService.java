package com.shortlink.identity.application;

import com.nimbusds.jwt.SignedJWT;
import com.shortlink.identity.JwtTokenService;
import com.shortlink.identity.AbuseProperties;
import com.shortlink.identity.infrastructure.IdentityRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthenticationService {
    private final IdentityRepository repository; private final PasswordEncoder encoder; private final JwtTokenService tokens; private final Clock clock; private final AbuseProperties abuse;
    public AuthenticationService(IdentityRepository repository, PasswordEncoder encoder, JwtTokenService tokens, Clock clock, AbuseProperties abuse) { this.repository=repository; this.encoder=encoder; this.tokens=tokens; this.clock=clock; this.abuse=abuse; }
    public JwtTokenService.Issued login(String email, String password, String abuseKey) {
        if (!repository.abuseAllowed("login:"+(abuseKey==null?"unknown":abuseKey),clock.instant(),abuse.maxAttempts(),abuse.window())) throw new AuthenticationFailure();
        IdentityRepository.UserCredentials c = repository.credentials(email);
        if (c == null || !encoder.matches(password, c.passwordHash())) throw new AuthenticationFailure();
        if (!c.verified()) throw new EmailVerificationRequired();
        return issue(c.id(), c.epoch());
    }
    @Transactional(noRollbackFor=RefreshReuse.class) public JwtTokenService.Issued refresh(String serialized) {
        SignedJWT old = parse(serialized, "refresh"); String hash=hash(serialized); Instant now=clock.instant();
        if (repository.rotated(hash)) { UUID user=user(old); repository.revokeAll(user,now); throw new RefreshReuse(); }
        if (!repository.sessionExists(hash)) throw new AuthenticationFailure();
        UUID user=user(old); long epoch=repository.epoch(user); JwtTokenService.Issued issued=tokens.issue(user.toString(),UUID.randomUUID().toString(),epoch); IdentityRepository.Rotation rotation=repository.rotate(hash,hash(issued.refresh().serialize()),now);
        if (rotation == null) throw new AuthenticationFailure(); return issued;
    }
    public void logout(UUID user) { if (user != null) repository.revokeAll(user,clock.instant()); }
    public SignedJWT parseAccess(String serialized) { return parse(serialized,"access"); }
    private JwtTokenService.Issued issue(UUID user,long epoch) { UUID sid=UUID.randomUUID(); JwtTokenService.Issued issued=tokens.issue(user.toString(),sid.toString(),epoch); repository.createSession(user,sid,hash(issued.refresh().serialize()),clock.instant()); return issued; }
    private SignedJWT parse(String serialized,String expected) { try { SignedJWT jwt=tokens.parseAndVerify(serialized); if (!expected.equals(jwt.getJWTClaimsSet().getStringClaim("typ"))) throw new AuthenticationFailure(); return jwt; } catch (AuthenticationFailure e) { throw e; } catch (Exception e) { throw new AuthenticationFailure(); } }
    private UUID user(SignedJWT jwt) { try { return UUID.fromString(jwt.getJWTClaimsSet().getSubject()); } catch (Exception e) { throw new AuthenticationFailure(); } }
    public static String hash(String value) { try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); } catch (Exception e) { throw new IllegalStateException(e); } }
    public static class AuthenticationFailure extends RuntimeException { }
    public static class EmailVerificationRequired extends RuntimeException { }
    public static class RefreshReuse extends RuntimeException { }
}
