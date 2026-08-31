package com.shortlink.url.infrastructure.http;

import com.shortlink.url.application.CodeCollisionExhaustedException;
import com.shortlink.url.application.InvalidDestinationException;
import com.shortlink.url.application.LinkExpiredException;
import com.shortlink.url.application.LinkNotFoundException;
import com.shortlink.url.application.LinkStorageFailure;
import com.shortlink.url.application.InvalidOwnerLinkQueryException;
import com.shortlink.url.application.InvalidOwnerLinkCursorException;
import com.shortlink.url.application.OwnerLinkNotFoundException;
import com.shortlink.url.application.OwnerLinkRestoreExpiredException;
import com.shortlink.url.application.AliasAuthenticationRequiredException;
import com.shortlink.url.application.AliasVerifiedOwnerRequiredException;
import com.shortlink.url.application.AliasInvalidFormatException;
import com.shortlink.url.application.AliasStructurallyForbiddenException;
import com.shortlink.url.application.AliasReservedException;
import com.shortlink.url.application.AliasCanonicalConflictException;
import com.shortlink.url.application.AliasPersistenceUnavailableException;
import com.shortlink.url.application.AliasPersistenceFailureException;
import com.shortlink.url.application.LinkCreationRateLimitedException;
import com.shortlink.url.application.LinkCreationRateLimitUnavailableException;
import com.shortlink.url.application.ExpirationAuthenticationRequiredException;
import com.shortlink.url.application.ExpirationVerifiedOwnerRequiredException;
import com.shortlink.url.application.InvalidExpirationPolicyException;
import com.shortlink.analytics.AnalyticsNotFoundException;
import com.shortlink.analytics.AnalyticsReadUnavailableException;
import com.shortlink.url.infrastructure.observability.TraceIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class ProblemDetailsAdvice {
    @ExceptionHandler(AnalyticsNotFoundException.class) ResponseEntity<ProblemDetail> analyticsMissing(HttpServletRequest r) { return problem(HttpStatus.NOT_FOUND,"RESOURCE_NOT_FOUND","The request is invalid",r); }
    @ExceptionHandler(AnalyticsReadUnavailableException.class) ResponseEntity<ProblemDetail> analyticsUnavailable(HttpServletRequest r) { return problem(HttpStatus.SERVICE_UNAVAILABLE,"ANALYTICS_UNAVAILABLE","The request is invalid",r); }
    @ExceptionHandler(AliasAuthenticationRequiredException.class) ResponseEntity<ProblemDetail> aliasAuthentication(HttpServletRequest r) { return problem(HttpStatus.UNAUTHORIZED,"ALIAS_AUTHENTICATION_REQUIRED","The request is invalid",r); }
    @ExceptionHandler(AliasVerifiedOwnerRequiredException.class) ResponseEntity<ProblemDetail> aliasVerifiedOwner(HttpServletRequest r) { return problem(HttpStatus.FORBIDDEN,"ALIAS_VERIFIED_OWNER_REQUIRED","The request is invalid",r); }
    @ExceptionHandler(AliasInvalidFormatException.class) ResponseEntity<ProblemDetail> aliasFormat(HttpServletRequest r) { return problem(HttpStatus.BAD_REQUEST,"ALIAS_INVALID_FORMAT","The request is invalid",r); }
    @ExceptionHandler(AliasStructurallyForbiddenException.class) ResponseEntity<ProblemDetail> aliasStructure(HttpServletRequest r) { return problem(HttpStatus.UNPROCESSABLE_ENTITY,"ALIAS_STRUCTURALLY_FORBIDDEN","The request is invalid",r); }
    @ExceptionHandler(AliasReservedException.class) ResponseEntity<ProblemDetail> aliasReserved(HttpServletRequest r) { return problem(HttpStatus.UNPROCESSABLE_ENTITY,"ALIAS_RESERVED","The request is invalid",r); }
    @ExceptionHandler(AliasCanonicalConflictException.class) ResponseEntity<ProblemDetail> aliasConflict(HttpServletRequest r) { return problem(HttpStatus.CONFLICT,"ALIAS_CANONICAL_CONFLICT","The request is invalid",r); }
    @ExceptionHandler(AliasPersistenceUnavailableException.class) ResponseEntity<ProblemDetail> aliasUnavailable(HttpServletRequest r) { return problem(HttpStatus.SERVICE_UNAVAILABLE,"ALIAS_PERSISTENCE_UNAVAILABLE","The request is invalid",r); }
    @ExceptionHandler(AliasPersistenceFailureException.class) ResponseEntity<ProblemDetail> aliasFailure(HttpServletRequest r) { return problem(HttpStatus.INTERNAL_SERVER_ERROR,"ALIAS_PERSISTENCE_FAILURE","The request is invalid",r); }
    @ExceptionHandler(ExpirationAuthenticationRequiredException.class) ResponseEntity<ProblemDetail> expirationAuthentication(HttpServletRequest r) { return problem(HttpStatus.UNAUTHORIZED,"EXPIRATION_AUTHENTICATION_REQUIRED","The request is invalid",r); }
    @ExceptionHandler(ExpirationVerifiedOwnerRequiredException.class) ResponseEntity<ProblemDetail> expirationVerifiedOwner(HttpServletRequest r) { return problem(HttpStatus.FORBIDDEN,"EXPIRATION_VERIFIED_OWNER_REQUIRED","The request is invalid",r); }
    @ExceptionHandler(InvalidExpirationPolicyException.class) ResponseEntity<ProblemDetail> invalidExpiration(HttpServletRequest r) { return problem(HttpStatus.BAD_REQUEST,"INVALID_EXPIRATION_POLICY","The request is invalid",r); }
    @ExceptionHandler({InvalidOwnerLinkQueryException.class,InvalidOwnerLinkCursorException.class}) ResponseEntity<ProblemDetail> ownerQuery(RuntimeException e,HttpServletRequest r) { return problem(HttpStatus.BAD_REQUEST,"INVALID_OWNER_LINK_QUERY","The request is invalid",r); }
    @ExceptionHandler(OwnerLinkNotFoundException.class) ResponseEntity<ProblemDetail> ownerMissing(HttpServletRequest r) { return problem(HttpStatus.NOT_FOUND,"RESOURCE_NOT_FOUND","The request is invalid",r); }
    @ExceptionHandler(OwnerLinkRestoreExpiredException.class) ResponseEntity<ProblemDetail> ownerExpired(HttpServletRequest r) { return problem(HttpStatus.GONE,"RESTORE_WINDOW_EXPIRED","The request is invalid",r); }
    @ExceptionHandler(InvalidDestinationException.class)
    ResponseEntity<ProblemDetail> invalid(InvalidDestinationException ex, HttpServletRequest request) {
        return problem(HttpStatus.BAD_REQUEST, "INVALID_DESTINATION", ex.getMessage(), request);
    }

    @ExceptionHandler(LinkNotFoundException.class)
    ResponseEntity<?> missing(LinkNotFoundException ex, HttpServletRequest request) {
        if (acceptsHtml(request)) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).contentType(MediaType.TEXT_HTML)
                    .body(MissingLinkPage.HTML);
        }
        return problem(HttpStatus.NOT_FOUND, "LINK_NOT_FOUND", ex.getMessage(), request);
    }

    @ExceptionHandler(LinkExpiredException.class)
    ResponseEntity<ProblemDetail> expired(LinkExpiredException ex, HttpServletRequest request) {
        return problem(HttpStatus.GONE, "LINK_EXPIRED", ex.getMessage(), request);
    }

    @ExceptionHandler(CodeCollisionExhaustedException.class)
    ResponseEntity<ProblemDetail> exhausted(CodeCollisionExhaustedException ex, HttpServletRequest request) {
        return problem(HttpStatus.SERVICE_UNAVAILABLE, "CODE_COLLISION_EXHAUSTED", ex.getMessage(), request);
    }

    @ExceptionHandler(LinkStorageFailure.class)
    ResponseEntity<ProblemDetail> storage(LinkStorageFailure ex, HttpServletRequest request) {
        return problem(HttpStatus.SERVICE_UNAVAILABLE, "LINK_STORAGE_UNAVAILABLE", ex.getMessage(), request);
    }

    @ExceptionHandler(LinkCreationRateLimitedException.class)
    ResponseEntity<ProblemDetail> rateLimited(LinkCreationRateLimitedException ex, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .header("Retry-After", Long.toString(Math.max(0, ex.retryAfterSeconds())))
                .body(problemBody(HttpStatus.TOO_MANY_REQUESTS, "LINK_CREATION_RATE_LIMITED",
                        "The request is invalid", request));
    }

    @ExceptionHandler(LinkCreationRateLimitUnavailableException.class)
    ResponseEntity<ProblemDetail> rateLimitUnavailable(HttpServletRequest request) {
        return problem(HttpStatus.SERVICE_UNAVAILABLE, "LINK_CREATION_RATE_LIMIT_UNAVAILABLE",
                "The request is invalid", request);
    }

    private ResponseEntity<ProblemDetail> problem(HttpStatus status, String code, String detail,
                                                   HttpServletRequest request) {
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(problemBody(status, code, detail, request));
    }

    private ProblemDetail problemBody(HttpStatus status, String code, String detail,
                                      HttpServletRequest request) {
        ProblemDetail body = ProblemDetail.forStatusAndDetail(status, detail);
        body.setType(URI.create("urn:shortlink:problem:" + code.toLowerCase(java.util.Locale.ROOT)));
        body.setTitle(status.getReasonPhrase());
        body.setInstance(URI.create(request.getRequestURI()));
        body.setProperty("code", code);
        body.setProperty("traceId", TraceIdFilter.traceId(request));
        return body;
    }

    private boolean acceptsHtml(HttpServletRequest request) {
        String accept = request.getHeader(HttpHeaders.ACCEPT);
        if (accept == null) return false;
        try {
            return MediaType.parseMediaTypes(accept).stream()
                    .anyMatch(type -> type.getQualityValue() > 0
                            && type.getType().equals("text") && type.getSubtype().equals("html"));
        } catch (IllegalArgumentException ignored) {
            return false;
        }
    }
}
