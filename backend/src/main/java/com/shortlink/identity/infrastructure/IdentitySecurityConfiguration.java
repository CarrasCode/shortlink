package com.shortlink.identity.infrastructure;

import com.shortlink.identity.JwtProperties;
import com.shortlink.identity.AbuseProperties;
import com.shortlink.identity.application.AuthenticationService;
import com.shortlink.identity.infrastructure.IdentityRepository;
import com.shortlink.url.infrastructure.observability.TraceIdFilter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.util.UUID;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.config.annotation.web.configuration.WebSecurityCustomizer;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
@EnableConfigurationProperties({JwtProperties.class, AbuseProperties.class})
public class IdentitySecurityConfiguration {
    @Bean WebSecurityCustomizer rejectedAliasPaths() {
        return web -> web.requestRejectedHandler((request, response, rejected) -> {
            if (request.getRequestURI().startsWith("/r/")) {
                response.setStatus(404);
                response.setContentType("application/problem+json");
                response.getWriter().write("{\"type\":\"urn:shortlink:problem:link_not_found\",\"title\":\"Not Found\",\"status\":404,\"detail\":\"Link not found\",\"code\":\"LINK_NOT_FOUND\",\"traceId\":\""+TraceIdFilter.json(TraceIdFilter.traceId(request))+"\"}");
                return;
            }
            response.sendError(400);
        });
    }

    @Bean SecurityFilterChain security(HttpSecurity http, AuthenticationService auth, IdentityRepository repository, JwtProperties properties) throws Exception {
        http.csrf(c -> c.disable()).exceptionHandling(e -> e.authenticationEntryPoint((req,res,ex) -> { res.setStatus(401); res.setContentType("application/problem+json"); res.getWriter().write("{\"code\":\"AUTHENTICATION_REQUIRED\",\"status\":401,\"detail\":\"The request is invalid\",\"traceId\":\""+TraceIdFilter.json(TraceIdFilter.traceId(req))+"\"}"); })).sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a.requestMatchers("/api/v1/auth/**","/api/v1/links","/actuator/**","/r/**","/", "/*").permitAll().anyRequest().authenticated())
            .addFilterBefore(new CsrfCookieFilter(), UsernamePasswordAuthenticationFilter.class)
            .addFilterBefore(new AccessCookieFilter(auth,repository), UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }
    static class AccessCookieFilter extends OncePerRequestFilter {
        private final AuthenticationService auth; private final IdentityRepository repository; AccessCookieFilter(AuthenticationService auth,IdentityRepository repository){this.auth=auth;this.repository=repository;}
        protected void doFilterInternal(HttpServletRequest req,HttpServletResponse res,FilterChain chain) throws ServletException,IOException {
            Cookie c=cookie(req,"SL_ACCESS"); if(c!=null) try { var jwt=auth.parseAccess(c.getValue()); UUID id=UUID.fromString(jwt.getJWTClaimsSet().getSubject()); if(repository.epoch(id)!=jwt.getJWTClaimsSet().getLongClaim("ver")) { reject(req,res); return; } SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(id,null,java.util.List.of())); } catch(Exception e) { reject(req,res); return; }
            chain.doFilter(req,res);
        }
        protected boolean shouldNotFilter(HttpServletRequest req) {
            return req.getRequestURI().startsWith("/api/v1/auth/") && !req.getRequestURI().equals("/api/v1/auth/logout");
        }
        private void reject(HttpServletRequest req,HttpServletResponse res) throws IOException { res.setStatus(401); res.setContentType("application/problem+json"); res.getWriter().write("{\"code\":\"AUTHENTICATION_REQUIRED\",\"status\":401,\"detail\":\"The request is invalid\",\"traceId\":\""+TraceIdFilter.json(TraceIdFilter.traceId(req))+"\"}"); }
    }
    static class CsrfCookieFilter extends OncePerRequestFilter {
        protected void doFilterInternal(HttpServletRequest req,HttpServletResponse res,FilterChain chain) throws ServletException,IOException {
            boolean unsafe=!"GET".equals(req.getMethod())&&!"HEAD".equals(req.getMethod())&&!"OPTIONS".equals(req.getMethod());
            if (unsafe && (cookie(req,"SL_ACCESS")!=null || cookie(req,"SL_REFRESH")!=null)) { Cookie c=cookie(req,"XSRF-TOKEN"); String h=req.getHeader("X-XSRF-TOKEN"); if(c==null||h==null||!h.equals(c.getValue())) { res.setStatus(403); res.setContentType("application/problem+json"); res.getWriter().write("{\"type\":\"urn:shortlink:problem:csrf-invalid\",\"title\":\"Forbidden\",\"status\":403,\"detail\":\"The request is invalid\",\"code\":\"CSRF_INVALID\",\"traceId\":\""+TraceIdFilter.json(TraceIdFilter.traceId(req))+"\"}"); return; } }
            chain.doFilter(req,res);
        }
    }
    static Cookie cookie(HttpServletRequest r,String name){ if(r.getCookies()!=null) for(Cookie c:r.getCookies()) if(name.equals(c.getName())) return c; return null; }
}
