package com.shortlink.analytics;

import com.shortlink.caller.CallerContext;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/me")
public class OwnerAnalyticsController {
    private final OwnerAnalyticsService service; private final CallerContext caller;
    public OwnerAnalyticsController(OwnerAnalyticsService service, CallerContext caller) { this.service=service; this.caller=caller; }
    @GetMapping("/analytics")
    public ResponseEntity<OwnerAnalyticsResponse> ownerAnalytics() {
        UUID owner=caller.callerId().orElseThrow(); return ResponseEntity.ok(service.readOwner(owner));
    }
    @GetMapping("/links/{code}/analytics")
    public ResponseEntity<OwnerAnalyticsResponse> analytics(@PathVariable String code) {
        UUID owner=caller.callerId().orElseThrow(); return ResponseEntity.ok(service.read(owner,code));
    }
}
