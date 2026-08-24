package com.shortlink.url.infrastructure.http;
import com.shortlink.caller.CallerContext;
import com.shortlink.url.application.OwnerLinkManagementService;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1/me/links")
public class OwnerLinkController {
    private final OwnerLinkManagementService service; private final CallerContext caller;
    public OwnerLinkController(OwnerLinkManagementService service, CallerContext caller) { this.service=service; this.caller=caller; }
    @GetMapping public ResponseEntity<?> list(@RequestParam(required=false) String filter,@RequestParam(required=false) Integer limit,@RequestParam(required=false) String cursor,@RequestParam(required=false) String q) { return ResponseEntity.ok(service.list(id(),filter==null?"active":filter,limit==null?20:limit,cursor,q)); }
    @DeleteMapping("/{code}") public ResponseEntity<Void> delete(@PathVariable String code) { service.delete(id(),code); return ResponseEntity.noContent().build(); }
    @PostMapping("/{code}/restore") public ResponseEntity<Void> restore(@PathVariable String code) { service.restore(id(),code); return ResponseEntity.noContent().build(); }
    private UUID id() { return caller.callerId().orElseThrow(); }
}
