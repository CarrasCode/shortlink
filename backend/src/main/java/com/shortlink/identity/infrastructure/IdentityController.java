package com.shortlink.identity.infrastructure;

import com.shortlink.identity.application.IdentityActionInvalidException;
import com.shortlink.identity.application.IdentityService;
import com.shortlink.identity.application.AuthenticationService;
import com.shortlink.identity.JwtProperties;
import com.shortlink.url.infrastructure.observability.TraceIdFilter;
import java.util.UUID;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class IdentityController {
    private final IdentityService service; private final AuthenticationService authentication; private final JwtProperties jwt;
    public IdentityController(IdentityService service, AuthenticationService authentication, JwtProperties jwt) { this.service=service; this.authentication=authentication; this.jwt=jwt; }
    @PostMapping("/register") public ResponseEntity<Void> register(@RequestBody Credentials body, HttpServletRequest request) { service.register(body.email(),body.password(),key(request)); return ResponseEntity.accepted().build(); }
    @PostMapping("/resend-verification") public ResponseEntity<Void> resend(@RequestBody Email body, HttpServletRequest request) { service.resend(body.email(),key(request)); return ResponseEntity.accepted().build(); }
    @PostMapping("/recover") public ResponseEntity<Void> recover(@RequestBody Email body, HttpServletRequest request) { service.recover(body.email(),key(request)); return ResponseEntity.accepted().build(); }
    @PostMapping("/verify") public ResponseEntity<Void> verify(@RequestBody Token body) { service.verify(body.token()); return ResponseEntity.noContent().build(); }
    @PostMapping("/reset") public ResponseEntity<Void> reset(@RequestBody Reset body,HttpServletResponse response) { service.reset(body.token(),body.password()); clear(response); return ResponseEntity.noContent().build(); }
    @PostMapping("/login") public ResponseEntity<Void> login(@RequestBody Credentials body, HttpServletRequest request) {
        String email; try { email=com.shortlink.identity.IdentityRules.email(body.email()); } catch (IllegalArgumentException e) { throw new AuthenticationService.AuthenticationFailure(); }
        var issued=authentication.login(email,body.password(),key(request)); return cookies(issued);
    }
    @PostMapping("/refresh") public ResponseEntity<Void> refresh(HttpServletRequest request, HttpServletResponse response) {
        try {
            jakarta.servlet.http.Cookie c=java.util.Arrays.stream(request.getCookies()==null?new jakarta.servlet.http.Cookie[0]:request.getCookies()).filter(x->"SL_REFRESH".equals(x.getName())).findFirst().orElse(null);
            if(c==null) throw new AuthenticationService.AuthenticationFailure(); return cookies(authentication.refresh(c.getValue()));
        } catch (AuthenticationService.AuthenticationFailure failure) {
            clear(response); throw failure;
        }
    }
    @PostMapping("/logout") public ResponseEntity<Void> logout(java.security.Principal principal, HttpServletResponse response) {
        if(principal!=null) authentication.logout(UUID.fromString(principal.getName())); clear(response); return ResponseEntity.noContent().build();
    }
    private ResponseEntity<Void> cookies(com.shortlink.identity.JwtTokenService.Issued issued) { var b=ResponseEntity.noContent(); b.header("Set-Cookie",AuthCookie.token("SL_ACCESS",issued.access().serialize(),jwt.accessTtl(),jwt.secureCookies()).toString()); b.header("Set-Cookie",AuthCookie.token("SL_REFRESH",issued.refresh().serialize(),jwt.refreshTtl(),jwt.secureCookies()).toString()); b.header("Set-Cookie",AuthCookie.csrf(UUID.randomUUID().toString(),jwt.secureCookies()).toString()); return b.build(); }
    private void clear(HttpServletResponse response) { response.addHeader("Set-Cookie",AuthCookie.clear("SL_ACCESS",jwt.secureCookies()).toString()); response.addHeader("Set-Cookie",AuthCookie.clear("SL_REFRESH",jwt.secureCookies()).toString()); response.addHeader("Set-Cookie",AuthCookie.clear("XSRF-TOKEN",jwt.secureCookies()).toString()); }
    @ExceptionHandler(IdentityActionInvalidException.class) ResponseEntity<ProblemDetail> invalid(HttpServletRequest request) { return problem(HttpStatus.BAD_REQUEST,"AUTH_ACTION_INVALID",request); }
    @ExceptionHandler(AuthenticationService.AuthenticationFailure.class) ResponseEntity<ProblemDetail> authenticationFailure(HttpServletRequest request) { return problem(HttpStatus.UNAUTHORIZED,"AUTHENTICATION_FAILED",request); }
    @ExceptionHandler(AuthenticationService.EmailVerificationRequired.class) ResponseEntity<ProblemDetail> emailVerificationRequired(HttpServletRequest request) { return problem(HttpStatus.UNAUTHORIZED,"EMAIL_VERIFICATION_REQUIRED",request); }
    @ExceptionHandler(AuthenticationService.RefreshReuse.class) ResponseEntity<ProblemDetail> refreshReuse(HttpServletResponse response,HttpServletRequest request) { clear(response); return problem(HttpStatus.UNAUTHORIZED,"REFRESH_TOKEN_REUSE_DETECTED",request); }
    private ResponseEntity<ProblemDetail> problem(HttpStatus status,String code,HttpServletRequest request) { ProblemDetail p=ProblemDetail.forStatusAndDetail(status,"The authentication request is invalid"); p.setProperty("code",code); p.setProperty("traceId",request.getAttribute(TraceIdFilter.ATTRIBUTE)==null?"unknown":request.getAttribute(TraceIdFilter.ATTRIBUTE)); return ResponseEntity.status(status).body(p); }
    private String key(HttpServletRequest request) { return request.getRemoteAddr(); }
    public record Credentials(String email,String password) { }
    public record Email(String email) { }
    public record Token(String token) { }
    public record Reset(String token,String password) { }
}
