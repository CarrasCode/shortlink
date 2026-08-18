package com.shortlink.url.infrastructure.http;

import com.shortlink.url.application.CodeCollisionExhaustedException;
import com.shortlink.url.application.InvalidDestinationException;
import com.shortlink.url.application.LinkExpiredException;
import com.shortlink.url.application.LinkNotFoundException;
import com.shortlink.url.application.LinkStorageFailure;
import com.shortlink.url.infrastructure.observability.TraceIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class ProblemDetailsAdvice {
    @ExceptionHandler(InvalidDestinationException.class)
    ResponseEntity<ProblemDetail> invalid(InvalidDestinationException ex, HttpServletRequest request) {
        return problem(HttpStatus.BAD_REQUEST, "INVALID_DESTINATION", ex.getMessage(), request);
    }

    @ExceptionHandler(LinkNotFoundException.class)
    ResponseEntity<ProblemDetail> missing(LinkNotFoundException ex, HttpServletRequest request) {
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

    private ResponseEntity<ProblemDetail> problem(HttpStatus status, String code, String detail,
                                                   HttpServletRequest request) {
        ProblemDetail body = ProblemDetail.forStatusAndDetail(status, detail);
        body.setType(URI.create("urn:shortlink:problem:" + code.toLowerCase(java.util.Locale.ROOT)));
        body.setTitle(status.getReasonPhrase());
        body.setInstance(URI.create(request.getRequestURI()));
        Object traceId = request.getAttribute(TraceIdFilter.ATTRIBUTE);
        body.setProperty("code", code);
        body.setProperty("traceId", traceId == null ? "unknown" : traceId.toString());
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(body);
    }
}
