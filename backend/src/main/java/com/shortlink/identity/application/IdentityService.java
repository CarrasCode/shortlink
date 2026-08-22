package com.shortlink.identity.application;

import com.shortlink.identity.IdentityRules;
import com.shortlink.identity.AbuseProperties;
import com.shortlink.identity.infrastructure.IdentityRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class IdentityService {
    private final IdentityRepository repository; private final PasswordEncoder encoder; private final EmailDelivery email; private final Clock clock;
    private final SecureRandom random = new SecureRandom(); private final AbuseProperties abuse;
    public IdentityService(IdentityRepository repository, PasswordEncoder encoder, EmailDelivery email, Clock clock, AbuseProperties abuse) { this.repository=repository; this.encoder=encoder; this.email=email; this.clock=clock; this.abuse=abuse; }
    @Transactional public void register(String rawEmail, String password, String abuseKey) {
        if (!IdentityRules.passwordIsValid(password) || !allowed("register", abuseKey)) return;
        String address; try { address=IdentityRules.email(rawEmail); } catch (IllegalArgumentException e) { return; }
        UUID user=repository.register(address, encoder.encode(password), now()); if (user != null) send(user,address,"VERIFY",Duration.ofHours(24));
    }
    @Transactional public void resend(String rawEmail, String abuseKey) { action(rawEmail, abuseKey, "resend", "VERIFY", Duration.ofHours(24), true); }
    @Transactional public void recover(String rawEmail, String abuseKey) { action(rawEmail, abuseKey, "recover", "RESET", Duration.ofMinutes(30), false); }
    @Transactional public void verify(String token) { consume(token,"VERIFY", true); }
    @Transactional public void reset(String token, String password) { if (!IdentityRules.passwordIsValid(password)) throw new IdentityActionInvalidException(); UUID user=consume(token,"RESET",false); if (!repository.reset(user,encoder.encode(password))) throw new IdentityActionInvalidException(); repository.revokeAll(user,now()); }
    public boolean unverifiedLogin(String rawEmail, String password) { try { return !repository.verified(IdentityRules.email(rawEmail)); } catch (IllegalArgumentException e) { return false; } }
    public Profile profile(UUID user) { return repository.profile(user); }
    public record Profile(String email, boolean emailVerified) { }
    private void action(String raw, String key, String op, String purpose, Duration ttl, boolean verification) { if (!allowed(op,key)) return; String address; try { address=IdentityRules.email(raw); } catch (IllegalArgumentException e) { return; } UUID user=repository.user(address); if (user != null && (verification ? !repository.verified(address) : true)) send(user,address,purpose,ttl); }
    private void send(UUID user,String address,String purpose,Duration ttl) { String token=HexFormat.of().formatHex(random.generateSeed(32)); repository.issue(user,purpose,digest(token),now().plus(ttl),now()); if ("VERIFY".equals(purpose)) email.sendVerification(address,token); else email.sendReset(address,token); }
    private UUID consume(String token,String purpose,boolean verify) { if (token==null || token.isBlank()) throw new IdentityActionInvalidException(); Instant current=now(); UUID user=repository.consume(digest(token),purpose,current); if (user==null || (verify && !repository.verify(user,current))) throw new IdentityActionInvalidException(); return user; }
    private boolean allowed(String op,String key) { return repository.abuseAllowed(op+":"+(key==null?"unknown":key),now(),abuse.maxAttempts(),abuse.window()); }
    private Instant now() { return clock.instant(); }
    private String digest(String value) { try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); } catch (Exception e) { throw new IllegalStateException(e); } }
}
