package com.shortlink.identity.infrastructure;
import com.shortlink.caller.CallerContext;
import com.shortlink.identity.application.IdentityService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1/me")
public class ProfileController {
    private final IdentityService service; private final CallerContext caller;
    public ProfileController(IdentityService service, CallerContext caller) { this.service=service; this.caller=caller; }
    @GetMapping public ResponseEntity<IdentityService.Profile> profile() { return ResponseEntity.ok(service.profile(caller.callerId().orElseThrow())); }
}
